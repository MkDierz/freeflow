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
 * Finance ledger core. Every function takes an explicit `userId` (from the
 * server session — never from client input) and, except `ensureFinanceSetup`,
 * runs inside a caller-provided transaction so wallet balances and ledger
 * rows always mutate atomically together. Throws `FinanceError` with
 * user-facing messages (optionally tagged with a form field).
 */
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

async function getOwnedWallet(
  tx: Tx,
  userId: string,
  walletId: string,
  options: { requireActive?: boolean } = {}
) {
  const wallet = await tx.financeWallet.findFirst({
    where: { id: walletId, userId },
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

async function linkUserCategory(tx: Tx, userId: string, categoryId: string) {
  await tx.userFinanceCategory.upsert({
    where: { userId_categoryId: { userId, categoryId } },
    create: { userId, categoryId },
    update: {},
  })
}

async function linkUserTag(tx: Tx, userId: string, tagId: string) {
  await tx.userFinanceTag.upsert({
    where: { userId_tagId: { userId, tagId } },
    create: { userId, tagId },
    update: {},
  })
}

/**
 * Resolve a category reference for a user: an existing category id, or a new
 * inline category (normalized find-or-create in the master table + user
 * link). Subcategory parents must themselves be roots (max depth 2).
 */
export async function resolveCategoryForUser(
  tx: Tx,
  userId: string,
  input: CategoryRefInput
): Promise<string> {
  const newName = input.newCategoryName?.trim()
  if (newName) {
    const normalized = normalizeCategoryName(newName)
    if (!normalized) {
      throw new FinanceError("Category name is required.", "categoryId")
    }
    const parentId = input.newCategoryParentId || null
    if (parentId) {
      const parent = await tx.financeCategory.findUnique({
        where: { id: parentId },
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
      where: { nameKey },
      create: { name: normalized, nameKey, parentId },
      update: {},
    })
    await linkUserCategory(tx, userId, category.id)
    return category.id
  }

  if (input.categoryId) {
    const category = await tx.financeCategory.findUnique({
      where: { id: input.categoryId },
    })
    if (!category) {
      throw new FinanceError("Category not found.", "categoryId")
    }
    await linkUserCategory(tx, userId, category.id)
    return category.id
  }

  throw new FinanceError("Choose a category or create a new one.", "categoryId")
}

/** System-reserved root category (`transfer` / `adjustment`), self-healing. */
export async function resolveSystemCategory(
  tx: Tx,
  userId: string,
  name: "transfer" | "adjustment"
): Promise<string> {
  const nameKey = categoryNameKey(null, name)
  const category = await tx.financeCategory.upsert({
    where: { nameKey },
    create: { name, nameKey, parentId: null, isSystem: true },
    update: {},
  })
  await linkUserCategory(tx, userId, category.id)
  return category.id
}

/** Normalize, find-or-create master tags, link them to the user. */
export async function resolveTagsForUser(
  tx: Tx,
  userId: string,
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
    const tag = await tx.financeTag.upsert({
      where: { slug },
      create: { slug },
      update: {},
    })
    await linkUserTag(tx, userId, tag.id)
    tagIds.push(tag.id)
  }
  return tagIds
}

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
// Provisioning (lazy setup for new and pre-existing users)
// ---------------------------------------------------------------------------

async function ensureFinanceSetupInTx(tx: Tx, userId: string) {
  const defaultCurrency = await tx.financeCurrency.findFirst({
    where: { isDefault: true },
  })
  if (!defaultCurrency || !defaultCurrency.isActive) {
    throw new FinanceError(
      "Finance is not set up yet. Ask an administrator to seed currencies and system categories."
    )
  }

  const wallets = await tx.financeWallet.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, isMain: true, archivedAt: true },
  })

  if (wallets.length === 0) {
    await tx.financeWallet.create({
      data: {
        userId,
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
      where: { userId, isMain: true },
      data: { isMain: false },
    })
    await tx.financeWallet.update({
      where: { id: candidate.id },
      data: { isMain: true },
    })
  }

  const systemCategories = await tx.financeCategory.findMany({
    where: { isSystem: true },
    select: { id: true },
  })
  if (systemCategories.length) {
    await tx.userFinanceCategory.createMany({
      data: systemCategories.map((category) => ({
        userId,
        categoryId: category.id,
      })),
      skipDuplicates: true,
    })
  }

  const systemTags = await tx.financeTag.findMany({
    where: { isSystem: true },
    select: { id: true },
  })
  if (systemTags.length) {
    await tx.userFinanceTag.createMany({
      data: systemTags.map((tag) => ({ userId, tagId: tag.id })),
      skipDuplicates: true,
    })
  }
}

/**
 * Idempotently make sure the user has a main wallet (in the default
 * currency) and links to all system categories/tags. Safe to call on every
 * finance page/action entry; covers users registered before this feature
 * existed, not just future signups. Retries once if a concurrent first visit
 * wins the one-main-wallet partial index race.
 */
export async function ensureFinanceSetup(userId: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await prisma.$transaction((tx) => ensureFinanceSetupInTx(tx, userId))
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
  userId: string,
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

  const walletCount = await tx.financeWallet.count({ where: { userId } })
  const isMain = walletCount === 0 ? true : input.makeMain === true
  if (isMain) {
    await tx.financeWallet.updateMany({
      where: { userId, isMain: true },
      data: { isMain: false },
    })
  }

  return tx.financeWallet.create({
    data: {
      userId,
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
  userId: string,
  walletId: string,
  input: { name: string; initialBalance?: Money }
) {
  const wallet = await getOwnedWallet(tx, userId, walletId, {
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
  userId: string,
  walletId: string,
  archived: boolean
) {
  const wallet = await getOwnedWallet(tx, userId, walletId, {
    requireActive: false,
  })
  if (archived && wallet.isMain) {
    throw new FinanceError(
      "This is your main wallet. Promote another wallet to main before archiving it."
    )
  }
  await tx.financeWallet.update({
    where: { id: walletId },
    data: { archivedAt: archived ? new Date() : null },
  })
}

export async function setMainFinanceWallet(
  tx: Tx,
  userId: string,
  walletId: string
) {
  const wallet = await getOwnedWallet(tx, userId, walletId)
  if (wallet.isMain) return wallet
  await tx.financeWallet.updateMany({
    where: { userId, isMain: true },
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
  userId: string,
  input: CreateSingleInput
) {
  const wallet = await getOwnedWallet(tx, userId, input.walletId)
  assertPositive(input.amount)
  assertScale(input.amount, wallet.currency.decimalPlaces)

  const categoryId = await resolveCategoryForUser(tx, userId, input.category)
  const tagIds = await resolveTagsForUser(tx, userId, input.tagNames)
  const direction = input.type === "INCOME" ? "INFLOW" : "OUTFLOW"

  const transaction = await tx.financeTransaction.create({
    data: {
      userId,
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
  userId: string,
  input: CreateTransferInput
) {
  if (input.sourceWalletId === input.destinationWalletId) {
    throw new FinanceError(
      "Source and destination wallets must be different.",
      "destinationWalletId"
    )
  }
  const source = await getOwnedWallet(tx, userId, input.sourceWalletId)
  const destination = await getOwnedWallet(
    tx,
    userId,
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
    ? await resolveCategoryForUser(tx, userId, input.category!)
    : await resolveSystemCategory(tx, userId, "transfer")
  const tagIds = await resolveTagsForUser(tx, userId, input.tagNames)
  const transferGroupId = randomUUID()

  const sourceLeg = await tx.financeTransaction.create({
    data: {
      userId,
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
      userId,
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
  userId: string,
  input: {
    walletId: string
    targetActualBalance: Money
    occurredAt: Date
    note: string | null
    tagNames: readonly string[]
  }
) {
  const wallet = await getOwnedWallet(tx, userId, input.walletId)
  assertScale(
    input.targetActualBalance,
    wallet.currency.decimalPlaces,
    "Actual balance"
  )

  const delta = input.targetActualBalance.minus(wallet.balance)
  if (delta.isZero()) return { adjusted: false as const, id: null }

  const categoryId = await resolveSystemCategory(tx, userId, "adjustment")
  const tagIds = await resolveTagsForUser(tx, userId, input.tagNames)
  const direction = delta.gt(0) ? "INFLOW" : "OUTFLOW"

  const transaction = await tx.financeTransaction.create({
    data: {
      userId,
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

async function getOwnedTransaction(tx: Tx, userId: string, id: string) {
  const transaction = await tx.financeTransaction.findFirst({
    where: { id, userId },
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
  userId: string,
  id: string,
  input: UpdateSingleInput | UpdateTransferInput | UpdateAdjustmentInput
) {
  const existing = await getOwnedTransaction(tx, userId, id)

  if (existing.transferGroupId) {
    return updateTransferLegs(
      tx,
      userId,
      existing,
      input as UpdateTransferInput
    )
  }
  if (existing.type === "ADJUSTMENT") {
    return updateAdjustment(
      tx,
      userId,
      existing,
      input as UpdateAdjustmentInput
    )
  }
  return updateSingle(tx, userId, existing, input as UpdateSingleInput)
}

type OwnedTransaction = Awaited<ReturnType<typeof getOwnedTransaction>>

async function updateSingle(
  tx: Tx,
  userId: string,
  existing: OwnedTransaction,
  input: UpdateSingleInput
) {
  const newWallet = await getOwnedWallet(tx, userId, input.walletId, {
    // Keeping the same (possibly archived) wallet is fine; moving to a
    // different wallet requires it to be active.
    requireActive: input.walletId === existing.walletId ? false : true,
  })
  assertPositive(input.amount)
  assertScale(input.amount, newWallet.currency.decimalPlaces)

  const categoryId = await resolveCategoryForUser(tx, userId, {
    categoryId: input.category.categoryId || existing.categoryId,
    newCategoryName: input.category.newCategoryName,
    newCategoryParentId: input.category.newCategoryParentId,
  })
  const tagIds = await resolveTagsForUser(tx, userId, input.tagNames)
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
  userId: string,
  existing: OwnedTransaction,
  input: UpdateAdjustmentInput
) {
  assertPositive(input.amount)
  assertScale(input.amount, existing.wallet.currency.decimalPlaces)
  const tagIds = await resolveTagsForUser(tx, userId, input.tagNames)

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
  userId: string,
  existing: OwnedTransaction,
  input: UpdateTransferInput
) {
  const legs = await tx.financeTransaction.findMany({
    where: { transferGroupId: existing.transferGroupId!, userId },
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
    ? await resolveCategoryForUser(tx, userId, input.category!)
    : sourceLeg.categoryId
  const tagIds = await resolveTagsForUser(tx, userId, input.tagNames)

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
  userId: string,
  id: string
) {
  const existing = await getOwnedTransaction(tx, userId, id)

  if (existing.transferGroupId) {
    const legs = await tx.financeTransaction.findMany({
      where: { transferGroupId: existing.transferGroupId, userId },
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
