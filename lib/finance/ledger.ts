import { randomUUID } from "node:crypto"

import { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import {
  assertPositive,
  assertScale,
  toMoneyString,
  type Money,
} from "@/lib/finance/money"
import {
  categoryNameKey,
  normalizeCategoryName,
  normalizeFinanceTagSlug,
} from "@/lib/finance/normalize"

/**
 * Finance ledger core. Every function takes an explicit `FinanceScope`
 * (active company + actor membership + actor user id, resolved server-side
 * from the session — never from client input) and, except
 * `ensureFinanceSetup`, runs inside a caller-provided transaction so wallet
 * balances and ledger rows always mutate atomically together. Throws
 * `FinanceError` with user-facing messages (optionally tagged with a form
 * field). All company finance members share the company's wallets and
 * transactions; `createdById` is audit-only.
 */
export type FinanceScope = {
  companyId: string
  membershipId: string
  userId: string
}
import { FinanceError } from "@/lib/finance/errors"

export { FinanceError }

type Tx = Prisma.TransactionClient

export type CategoryRefInput = {
  categoryId?: string | null
  newCategoryName?: string | null
  newCategoryParentId?: string | null
}

function isP2002(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  )
}

// ---------------------------------------------------------------------------
// Low-level helpers
// ---------------------------------------------------------------------------

async function getCompanyWallet(
  tx: Tx,
  companyId: string,
  walletId: string,
  options: { requireActive?: boolean } = {}
) {
  const wallet = await tx.financeWallet.findFirst({
    where: { id: walletId, companyId },
    include: { currency: true },
  })
  if (!wallet) throw new FinanceError("Wallet not found.", "walletId")
  if (options.requireActive !== false && wallet.archivedAt) {
    throw new FinanceError("That wallet is archived.", "walletId")
  }
  return wallet
}

/** Apply a signed delta to a wallet balance atomically. */
async function applyBalanceDelta(tx: Tx, walletId: string, delta: Money) {
  if (delta.isZero()) return
  await tx.financeWallet.update({
    where: { id: walletId },
    data: delta.gt(0)
      ? { balance: { increment: delta } }
      : { balance: { decrement: delta.abs() } },
  })
}

/** Signed ledger effect of a transaction row. */
function signedAmount(direction: string, amount: Money): Money {
  return direction === "INFLOW" ? amount : amount.negated()
}

async function linkMembershipCategory(
  tx: Tx,
  membershipId: string,
  categoryId: string
) {
  await tx.membershipFinanceCategory.upsert({
    where: { membershipId_categoryId: { membershipId, categoryId } },
    create: { membershipId, categoryId },
    update: {},
  })
}

async function linkMembershipTag(tx: Tx, membershipId: string, tagId: string) {
  await tx.membershipFinanceTag.upsert({
    where: { membershipId_tagId: { membershipId, tagId } },
    create: { membershipId, tagId },
    update: {},
  })
}

/**
 * Resolve a category reference for the scope's company: an existing category
 * id (company-owned or a platform system template), or a new inline category
 * (normalized find-or-create in the company dictionary + membership link).
 * Subcategory parents must themselves be roots (max depth 2).
 */
export async function resolveCategoryForCompany(
  tx: Tx,
  scope: FinanceScope,
  input: CategoryRefInput
): Promise<string> {
  const inScope = {
    OR: [{ companyId: scope.companyId }, { companyId: null }],
  }
  const newName = input.newCategoryName?.trim()
  if (newName) {
    const normalized = normalizeCategoryName(newName)
    if (!normalized) {
      throw new FinanceError("Category name is required.", "categoryId")
    }
    const parentId = input.newCategoryParentId || null
    if (parentId) {
      const parent = await tx.financeCategory.findFirst({
        where: { id: parentId, ...inScope },
      })
      if (!parent) {
        throw new FinanceError("Parent category not found.", "categoryId")
      }
      if (parent.parentId !== null) {
        throw new FinanceError(
          "Subcategories can only be nested inside a root category.",
          "categoryId"
        )
      }
    }
    const nameKey = categoryNameKey(parentId, normalized)
    const category = await tx.financeCategory.upsert({
      where: {
        companyId_nameKey: { companyId: scope.companyId, nameKey },
      },
      create: {
        companyId: scope.companyId,
        name: normalized,
        nameKey,
        parentId,
      },
      update: {},
    })
    await linkMembershipCategory(tx, scope.membershipId, category.id)
    return category.id
  }

  if (input.categoryId) {
    const category = await tx.financeCategory.findFirst({
      where: { id: input.categoryId, ...inScope },
    })
    if (!category) {
      throw new FinanceError("Category not found.", "categoryId")
    }
    await linkMembershipCategory(tx, scope.membershipId, category.id)
    return category.id
  }

  throw new FinanceError("Choose a category or create a new one.", "categoryId")
}

/** Alias kept for readability at call sites. */
export const resolveCategoryForUser = resolveCategoryForCompany

/** System-reserved root category (`transfer` / `adjustment`), self-healing (platform template). */
export async function resolveSystemCategory(
  tx: Tx,
  scope: FinanceScope,
  name: "transfer" | "adjustment"
): Promise<string> {
  const nameKey = categoryNameKey(null, name)
  let category = await tx.financeCategory.findFirst({
    where: { companyId: null, nameKey },
    select: { id: true },
  })
  if (!category) {
    category = await tx.financeCategory.create({
      data: { companyId: null, name, nameKey, parentId: null, isSystem: true },
      select: { id: true },
    })
  }
  await linkMembershipCategory(tx, scope.membershipId, category.id)
  return category.id
}

/** Normalize, find-or-create company tags (falling back to system templates), link to the membership. */
export async function resolveTagsForCompany(
  tx: Tx,
  scope: FinanceScope,
  tagNames: readonly string[]
): Promise<string[]> {
  const slugs = new Map<string, string>()
  for (const raw of tagNames) {
    if (!raw.trim()) continue
    const slug = normalizeFinanceTagSlug(raw)
    if (!slug) {
      throw new FinanceError("One of the tags is invalid.", "tags")
    }
    slugs.set(slug, slug)
  }
  const tagIds: string[] = []
  for (const slug of slugs.values()) {
    let tag =
      (await tx.financeTag.findFirst({
        where: { companyId: scope.companyId, slug },
        select: { id: true },
      })) ??
      (await tx.financeTag.findFirst({
        where: { companyId: null, slug },
        select: { id: true },
      }))
    if (!tag) {
      tag = await tx.financeTag.create({
        data: { companyId: scope.companyId, slug },
        select: { id: true },
      })
    }
    await linkMembershipTag(tx, scope.membershipId, tag.id)
    tagIds.push(tag.id)
  }
  return tagIds
}

export const resolveTagsForUser = resolveTagsForCompany

async function syncTransactionTags(
  tx: Tx,
  transactionId: string,
  tagIds: readonly string[]
) {
  await tx.financeTransactionTag.deleteMany({ where: { transactionId } })
  if (tagIds.length) {
    await tx.financeTransactionTag.createMany({
      data: tagIds.map((tagId) => ({ transactionId, tagId })),
      skipDuplicates: true,
    })
  }
}

// ---------------------------------------------------------------------------
// Provisioning (lazy setup for a company on first finance entry)
// ---------------------------------------------------------------------------

async function ensureFinanceSetupInTx(tx: Tx, scope: FinanceScope) {
  const defaultCurrency = await tx.financeCurrency.findFirst({
    where: { isDefault: true },
  })
  if (!defaultCurrency || !defaultCurrency.isActive) {
    throw new FinanceError(
      "Finance is not set up yet. Ask an administrator to seed currencies and system categories."
    )
  }

  const wallets = await tx.financeWallet.findMany({
    where: { companyId: scope.companyId },
    orderBy: { createdAt: "asc" },
    select: { id: true, isMain: true, archivedAt: true },
  })

  if (wallets.length === 0) {
    await tx.financeWallet.create({
      data: {
        companyId: scope.companyId,
        createdById: scope.userId,
        currencyId: defaultCurrency.id,
        name: "Main Wallet",
        balance: 0,
        initialBalance: 0,
        isMain: true,
      },
    })
  } else if (!wallets.some((w) => w.isMain)) {
    const candidate = wallets.find((w) => !w.archivedAt) ?? wallets[0]
    await tx.financeWallet.updateMany({
      where: { companyId: scope.companyId, isMain: true },
      data: { isMain: false },
    })
    await tx.financeWallet.update({
      where: { id: candidate.id },
      data: { isMain: true },
    })
  }

  const systemCategories = await tx.financeCategory.findMany({
    where: { isSystem: true, companyId: null },
    select: { id: true },
  })
  if (systemCategories.length) {
    await tx.membershipFinanceCategory.createMany({
      data: systemCategories.map((category) => ({
        membershipId: scope.membershipId,
        categoryId: category.id,
      })),
      skipDuplicates: true,
    })
  }

  const systemTags = await tx.financeTag.findMany({
    where: { isSystem: true, companyId: null },
    select: { id: true },
  })
  if (systemTags.length) {
    await tx.membershipFinanceTag.createMany({
      data: systemTags.map((tag) => ({
        membershipId: scope.membershipId,
        tagId: tag.id,
      })),
      skipDuplicates: true,
    })
  }
}

/**
 * Idempotently make sure the company has a main wallet (in the default
 * currency) and that the membership links to all system categories/tags.
 * Safe to call on every finance page/action entry. Retries once if a
 * concurrent first visit wins the one-main-wallet partial index race.
 */
export async function ensureFinanceSetup(scope: FinanceScope) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await prisma.$transaction((tx) => ensureFinanceSetupInTx(tx, scope))
      return
    } catch (error) {
      if (attempt === 0 && isP2002(error)) continue
      throw error
    }
  }
}

// ---------------------------------------------------------------------------
// Wallets
// ---------------------------------------------------------------------------

export async function createFinanceWallet(
  tx: Tx,
  scope: FinanceScope,
  input: {
    name: string
    currencyId: string
    initialBalance: Money
    makeMain?: boolean
  }
) {
  const currency = await tx.financeCurrency.findUnique({
    where: { id: input.currencyId },
  })
  if (!currency || !currency.isActive) {
    throw new FinanceError("Choose an active currency.", "currencyId")
  }
  assertScale(input.initialBalance, currency.decimalPlaces, "Initial balance")

  const walletCount = await tx.financeWallet.count({
    where: { companyId: scope.companyId },
  })
  const isMain = walletCount === 0 ? true : input.makeMain === true
  if (isMain) {
    await tx.financeWallet.updateMany({
      where: { companyId: scope.companyId, isMain: true },
      data: { isMain: false },
    })
  }

  return tx.financeWallet.create({
    data: {
      companyId: scope.companyId,
      createdById: scope.userId,
      currencyId: currency.id,
      name: input.name,
      balance: input.initialBalance,
      initialBalance: input.initialBalance,
      isMain,
    },
  })
}

export async function updateFinanceWallet(
  tx: Tx,
  scope: FinanceScope,
  walletId: string,
  input: { name: string; initialBalance?: Money }
) {
  const wallet = await getCompanyWallet(tx, scope.companyId, walletId, {
    requireActive: false,
  })
  const data: { name: string; initialBalance?: Money } = { name: input.name }

  if (input.initialBalance !== undefined) {
    assertScale(
      input.initialBalance,
      wallet.currency.decimalPlaces,
      "Initial balance"
    )
    if (!input.initialBalance.equals(wallet.initialBalance)) {
      const transactionCount = await tx.financeTransaction.count({
        where: { walletId },
      })
      if (transactionCount > 0) {
        throw new FinanceError(
          "Initial balance can only be changed before the wallet has transactions. Use balance adjustment instead.",
          "initialBalance"
        )
      }
      data.initialBalance = input.initialBalance
      // With no transactions, balance tracks initialBalance exactly.
      await tx.financeWallet.update({
        where: { id: walletId },
        data: { ...data, balance: input.initialBalance },
      })
      return
    }
  }

  await tx.financeWallet.update({ where: { id: walletId }, data })
}

export async function setFinanceWalletArchived(
  tx: Tx,
  scope: FinanceScope,
  walletId: string,
  archived: boolean
) {
  const wallet = await getCompanyWallet(tx, scope.companyId, walletId, {
    requireActive: false,
  })
  if (archived && wallet.isMain) {
    throw new FinanceError(
      "This is the company's main wallet. Promote another wallet to main before archiving it."
    )
  }
  await tx.financeWallet.update({
    where: { id: walletId },
    data: { archivedAt: archived ? new Date() : null },
  })
}

export async function setMainFinanceWallet(
  tx: Tx,
  scope: FinanceScope,
  walletId: string
) {
  const wallet = await getCompanyWallet(tx, scope.companyId, walletId)
  if (wallet.isMain) return wallet
  await tx.financeWallet.updateMany({
    where: { companyId: scope.companyId, isMain: true },
    data: { isMain: false },
  })
  return tx.financeWallet.update({
    where: { id: walletId },
    data: { isMain: true },
  })
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

export type CreateSingleInput = {
  walletId: string
  type: "INCOME" | "EXPENSE"
  amount: Money
  category: CategoryRefInput
  occurredAt: Date
  note: string | null
  tagNames: readonly string[]
}

export async function createSingleTransaction(
  tx: Tx,
  scope: FinanceScope,
  input: CreateSingleInput
) {
  const wallet = await getCompanyWallet(tx, scope.companyId, input.walletId)
  assertPositive(input.amount)
  assertScale(input.amount, wallet.currency.decimalPlaces)

  const categoryId = await resolveCategoryForCompany(tx, scope, input.category)
  const tagIds = await resolveTagsForCompany(tx, scope, input.tagNames)
  const direction = input.type === "INCOME" ? "INFLOW" : "OUTFLOW"

  const transaction = await tx.financeTransaction.create({
    data: {
      companyId: scope.companyId,
      createdById: scope.userId,
      walletId: wallet.id,
      categoryId,
      type: input.type,
      direction,
      amount: input.amount,
      note: input.note,
      occurredAt: input.occurredAt,
    },
  })
  await syncTransactionTags(tx, transaction.id, tagIds)
  await applyBalanceDelta(tx, wallet.id, signedAmount(direction, input.amount))
  return transaction
}

export type CreateTransferInput = {
  sourceWalletId: string
  destinationWalletId: string
  sourceAmount: Money
  destinationAmount?: Money | null
  category?: CategoryRefInput | null
  occurredAt: Date
  note: string | null
  tagNames: readonly string[]
}

export async function createTransferTransaction(
  tx: Tx,
  scope: FinanceScope,
  input: CreateTransferInput
) {
  if (input.sourceWalletId === input.destinationWalletId) {
    throw new FinanceError(
      "Source and destination wallets must be different.",
      "destinationWalletId"
    )
  }
  const source = await getCompanyWallet(
    tx,
    scope.companyId,
    input.sourceWalletId
  )
  const destination = await getCompanyWallet(
    tx,
    scope.companyId,
    input.destinationWalletId
  )
  // A destination-specific error should point at the destination field.
  assertPositive(input.sourceAmount, "Source amount")
  assertScale(
    input.sourceAmount,
    source.currency.decimalPlaces,
    "Source amount"
  )
  const destinationAmount = input.destinationAmount ?? input.sourceAmount
  assertPositive(destinationAmount, "Destination amount")
  assertScale(
    destinationAmount,
    destination.currency.decimalPlaces,
    "Destination amount"
  )

  const hasCategoryInput =
    input.category &&
    (input.category.categoryId || input.category.newCategoryName?.trim())
  const categoryId = hasCategoryInput
    ? await resolveCategoryForCompany(tx, scope, input.category!)
    : await resolveSystemCategory(tx, scope, "transfer")
  const tagIds = await resolveTagsForCompany(tx, scope, input.tagNames)
  const transferGroupId = randomUUID()

  const sourceLeg = await tx.financeTransaction.create({
    data: {
      companyId: scope.companyId,
      createdById: scope.userId,
      walletId: source.id,
      categoryId,
      type: "TRANSFER",
      direction: "OUTFLOW",
      amount: input.sourceAmount,
      transferGroupId,
      note: input.note,
      occurredAt: input.occurredAt,
    },
  })
  const destinationLeg = await tx.financeTransaction.create({
    data: {
      companyId: scope.companyId,
      createdById: scope.userId,
      walletId: destination.id,
      categoryId,
      type: "TRANSFER",
      direction: "INFLOW",
      amount: destinationAmount,
      transferGroupId,
      note: input.note,
      occurredAt: input.occurredAt,
    },
  })
  await syncTransactionTags(tx, sourceLeg.id, tagIds)
  await syncTransactionTags(tx, destinationLeg.id, tagIds)
  await applyBalanceDelta(tx, source.id, input.sourceAmount.negated())
  await applyBalanceDelta(tx, destination.id, destinationAmount)
  return { id: sourceLeg.id, transferGroupId }
}

/**
 * Reconcile a wallet to the user's actual (real-world) balance by booking
 * the difference as an ADJUSTMENT transaction. No-op when already reconciled.
 */
export async function adjustWalletBalance(
  tx: Tx,
  scope: FinanceScope,
  input: {
    walletId: string
    targetActualBalance: Money
    occurredAt: Date
    note: string | null
    tagNames: readonly string[]
  }
) {
  const wallet = await getCompanyWallet(tx, scope.companyId, input.walletId)
  assertScale(
    input.targetActualBalance,
    wallet.currency.decimalPlaces,
    "Actual balance"
  )

  const delta = input.targetActualBalance.minus(wallet.balance)
  if (delta.isZero()) return { adjusted: false as const, id: null }

  const categoryId = await resolveSystemCategory(tx, scope, "adjustment")
  const tagIds = await resolveTagsForCompany(tx, scope, input.tagNames)
  const direction = delta.gt(0) ? "INFLOW" : "OUTFLOW"

  const transaction = await tx.financeTransaction.create({
    data: {
      companyId: scope.companyId,
      createdById: scope.userId,
      walletId: wallet.id,
      categoryId,
      type: "ADJUSTMENT",
      direction,
      amount: delta.abs(),
      note: input.note ?? "Balance adjustment",
      occurredAt: input.occurredAt,
    },
  })
  await syncTransactionTags(tx, transaction.id, tagIds)
  await tx.financeWallet.update({
    where: { id: wallet.id },
    data: { balance: input.targetActualBalance },
  })
  return {
    adjusted: true as const,
    id: transaction.id,
    delta: toMoneyString(delta),
  }
}

export type UpdateSingleInput = {
  walletId: string
  type: "INCOME" | "EXPENSE"
  amount: Money
  category: CategoryRefInput
  occurredAt: Date
  note: string | null
  tagNames: readonly string[]
}

export type UpdateTransferInput = {
  sourceAmount: Money
  destinationAmount?: Money | null
  category?: CategoryRefInput | null
  occurredAt: Date
  note: string | null
  tagNames: readonly string[]
}

export type UpdateAdjustmentInput = {
  amount: Money
  occurredAt: Date
  note: string | null
  tagNames: readonly string[]
}

async function getCompanyTransaction(tx: Tx, companyId: string, id: string) {
  const transaction = await tx.financeTransaction.findFirst({
    where: { id, companyId },
    include: { wallet: { include: { currency: true } } },
  })
  if (!transaction) throw new FinanceError("Transaction not found.")
  return transaction
}

/**
 * Update rules by kind (the kind is derived from the stored row, never the
 * client): income/expense may change wallet and flip direction; adjustments
 * may change amount/date/note/tags only; transfers may change amounts,
 * date, note, category, tags — wallets are frozen on both legs.
 */
export async function updateFinanceTransaction(
  tx: Tx,
  scope: FinanceScope,
  id: string,
  input: UpdateSingleInput | UpdateTransferInput | UpdateAdjustmentInput
) {
  const existing = await getCompanyTransaction(tx, scope.companyId, id)

  if (existing.transferGroupId) {
    return updateTransferLegs(tx, scope, existing, input as UpdateTransferInput)
  }
  if (existing.type === "ADJUSTMENT") {
    return updateAdjustment(tx, scope, existing, input as UpdateAdjustmentInput)
  }
  return updateSingle(tx, scope, existing, input as UpdateSingleInput)
}

type OwnedTransaction = Awaited<ReturnType<typeof getCompanyTransaction>>

async function updateSingle(
  tx: Tx,
  scope: FinanceScope,
  existing: OwnedTransaction,
  input: UpdateSingleInput
) {
  const newWallet = await getCompanyWallet(
    tx,
    scope.companyId,
    input.walletId,
    {
      // Keeping the same (possibly archived) wallet is fine; moving to a
      // different wallet requires it to be active.
      requireActive: input.walletId === existing.walletId ? false : true,
    }
  )
  assertPositive(input.amount)
  assertScale(input.amount, newWallet.currency.decimalPlaces)

  const categoryId = await resolveCategoryForCompany(tx, scope, {
    categoryId: input.category.categoryId || existing.categoryId,
    newCategoryName: input.category.newCategoryName,
    newCategoryParentId: input.category.newCategoryParentId,
  })
  const tagIds = await resolveTagsForCompany(tx, scope, input.tagNames)
  const newDirection = input.type === "INCOME" ? "INFLOW" : "OUTFLOW"

  await applyBalanceDelta(
    tx,
    existing.walletId,
    signedAmount(existing.direction, existing.amount).negated()
  )
  await applyBalanceDelta(
    tx,
    newWallet.id,
    signedAmount(newDirection, input.amount)
  )

  const updated = await tx.financeTransaction.update({
    where: { id: existing.id },
    data: {
      walletId: newWallet.id,
      type: input.type,
      direction: newDirection,
      amount: input.amount,
      categoryId,
      occurredAt: input.occurredAt,
      note: input.note,
    },
  })
  await syncTransactionTags(tx, existing.id, tagIds)
  return updated
}

async function updateAdjustment(
  tx: Tx,
  scope: FinanceScope,
  existing: OwnedTransaction,
  input: UpdateAdjustmentInput
) {
  assertPositive(input.amount)
  assertScale(input.amount, existing.wallet.currency.decimalPlaces)
  const tagIds = await resolveTagsForCompany(tx, scope, input.tagNames)

  await applyBalanceDelta(
    tx,
    existing.walletId,
    signedAmount(existing.direction, existing.amount).negated()
  )
  await applyBalanceDelta(
    tx,
    existing.walletId,
    signedAmount(existing.direction, input.amount)
  )

  const updated = await tx.financeTransaction.update({
    where: { id: existing.id },
    data: {
      amount: input.amount,
      occurredAt: input.occurredAt,
      note: input.note,
    },
  })
  await syncTransactionTags(tx, existing.id, tagIds)
  return updated
}

async function updateTransferLegs(
  tx: Tx,
  scope: FinanceScope,
  existing: OwnedTransaction,
  input: UpdateTransferInput
) {
  const legs = await tx.financeTransaction.findMany({
    where: {
      transferGroupId: existing.transferGroupId!,
      companyId: scope.companyId,
    },
    include: { wallet: { include: { currency: true } } },
  })
  const sourceLeg = legs.find((leg) => leg.direction === "OUTFLOW")
  const destinationLeg = legs.find((leg) => leg.direction === "INFLOW")
  if (!sourceLeg || !destinationLeg) {
    throw new FinanceError("Transfer legs not found.")
  }

  assertPositive(input.sourceAmount, "Source amount")
  assertScale(
    input.sourceAmount,
    sourceLeg.wallet.currency.decimalPlaces,
    "Source amount"
  )
  const destinationAmount = input.destinationAmount ?? destinationLeg.amount
  assertPositive(destinationAmount, "Destination amount")
  assertScale(
    destinationAmount,
    destinationLeg.wallet.currency.decimalPlaces,
    "Destination amount"
  )

  const hasCategoryInput =
    input.category &&
    (input.category.categoryId || input.category.newCategoryName?.trim())
  const categoryId = hasCategoryInput
    ? await resolveCategoryForCompany(tx, scope, input.category!)
    : sourceLeg.categoryId
  const tagIds = await resolveTagsForCompany(tx, scope, input.tagNames)

  // Reverse both legs, then apply the new amounts.
  await applyBalanceDelta(tx, sourceLeg.walletId, sourceLeg.amount)
  await applyBalanceDelta(
    tx,
    destinationLeg.walletId,
    destinationLeg.amount.negated()
  )
  await applyBalanceDelta(tx, sourceLeg.walletId, input.sourceAmount.negated())
  await applyBalanceDelta(tx, destinationLeg.walletId, destinationAmount)

  await tx.financeTransaction.update({
    where: { id: sourceLeg.id },
    data: {
      amount: input.sourceAmount,
      categoryId,
      occurredAt: input.occurredAt,
      note: input.note,
    },
  })
  await tx.financeTransaction.update({
    where: { id: destinationLeg.id },
    data: {
      amount: destinationAmount,
      categoryId,
      occurredAt: input.occurredAt,
      note: input.note,
    },
  })
  await syncTransactionTags(tx, sourceLeg.id, tagIds)
  await syncTransactionTags(tx, destinationLeg.id, tagIds)
  return { id: sourceLeg.id }
}

/**
 * Delete a transaction, reversing its balance effect. Deleting either leg
 * of a transfer deletes both legs atomically.
 */
export async function deleteFinanceTransaction(
  tx: Tx,
  scope: FinanceScope,
  id: string
) {
  const existing = await getCompanyTransaction(tx, scope.companyId, id)

  if (existing.transferGroupId) {
    const legs = await tx.financeTransaction.findMany({
      where: {
        transferGroupId: existing.transferGroupId,
        companyId: scope.companyId,
      },
    })
    for (const leg of legs) {
      await applyBalanceDelta(
        tx,
        leg.walletId,
        signedAmount(leg.direction, leg.amount).negated()
      )
    }
    await tx.financeTransaction.deleteMany({
      where: { id: { in: legs.map((leg) => leg.id) } },
    })
    return { id: existing.id }
  }

  await applyBalanceDelta(
    tx,
    existing.walletId,
    signedAmount(existing.direction, existing.amount).negated()
  )
  await tx.financeTransaction.delete({ where: { id: existing.id } })
  return { id: existing.id }
}
