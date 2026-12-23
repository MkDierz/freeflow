import { revalidatePath } from "next/cache"

import { requireFinanceFeature, type AuthedTenant } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import {
  FinanceError,
  adjustWalletBalance,
  createFinanceWallet,
  createSingleTransaction,
  createTransferTransaction,
  deleteFinanceTransaction,
  ensureFinanceSetup,
  resolveCategoryForCompany,
  setFinanceWalletArchived,
  setMainFinanceWallet,
  updateFinanceTransaction,
  updateFinanceWallet,
  type FinanceScope,
} from "@/lib/finance/ledger"
import { parseMoney } from "@/lib/finance/money"
import { RESERVED_SYSTEM_CATEGORY_NAMES } from "@/lib/finance/normalize"
import { parseDateTimeLocal } from "@/lib/finance/time"
import {
  adjustmentSchema,
  categoryCreateSchema,
  transactionFormSchema,
  walletCreateSchema,
  walletUpdateSchema,
} from "@/lib/validations/finance"

export type FinanceActionResult =
  | { ok: true; id?: string }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string[]> }

function safeError(formError = "Something went wrong. Please try again.") {
  return { ok: false as const, formError }
}

function validationError(error: unknown): FinanceActionResult {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (
      error as { issues: Array<{ path: (string | number)[]; message: string }> }
    ).issues
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of issues) {
      const key = String(issue.path[0] ?? "form")
      fieldErrors[key] ??= []
      fieldErrors[key].push(issue.message)
    }
    return { ok: false, formError: "Please check the form.", fieldErrors }
  }
  return safeError()
}

function ledgerError(error: unknown): FinanceActionResult {
  if (error instanceof FinanceError) {
    return {
      ok: false,
      formError: error.message,
      fieldErrors: error.field ? { [error.field]: [error.message] } : undefined,
    }
  }
  return safeError()
}

function revalidateFinancePaths() {
  revalidatePath("/finance")
  revalidatePath("/finance/wallets")
  revalidatePath("/finance/wallets/[id]/edit", "page")
  revalidatePath("/finance/transactions")
  revalidatePath("/finance/transactions/[id]/edit", "page")
  revalidatePath("/finance/categories")
}

function scopeOf(session: AuthedTenant): FinanceScope {
  return {
    companyId: session.companyId,
    membershipId: session.membershipId,
    userId: session.user.id,
  }
}

async function setupForScope(scope: FinanceScope) {
  await ensureFinanceSetup(scope)
}

// ---------------------------------------------------------------------------
// Wallets
// ---------------------------------------------------------------------------

export async function createWallet(
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  let parsed
  try {
    parsed = walletCreateSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    await setupForScope(scope)
    const wallet = await prisma.$transaction((tx) =>
      createFinanceWallet(tx, scope, {
        name: parsed.name,
        currencyId: parsed.currencyId,
        initialBalance: parseMoney(parsed.initialBalance),
        makeMain: parsed.makeMain,
      })
    )
    revalidateFinancePaths()
    return { ok: true, id: wallet.id }
  } catch (error) {
    return ledgerError(error)
  }
}

export async function updateWallet(
  id: string,
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  if (!id || typeof id !== "string") return safeError("Missing wallet id.")
  let parsed
  try {
    parsed = walletUpdateSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    await prisma.$transaction((tx) =>
      updateFinanceWallet(tx, scope, id, {
        name: parsed.name,
        initialBalance:
          parsed.initialBalance !== undefined
            ? parseMoney(parsed.initialBalance)
            : undefined,
      })
    )
    revalidateFinancePaths()
    return { ok: true, id }
  } catch (error) {
    return ledgerError(error)
  }
}

export async function setWalletArchived(
  id: string,
  archived: boolean
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  if (!id || typeof id !== "string") return safeError("Missing wallet id.")
  try {
    await prisma.$transaction((tx) =>
      setFinanceWalletArchived(tx, scope, id, archived)
    )
    revalidateFinancePaths()
    return { ok: true, id }
  } catch (error) {
    return ledgerError(error)
  }
}

export async function setMainWallet(id: string): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  if (!id || typeof id !== "string") return safeError("Missing wallet id.")
  try {
    await prisma.$transaction((tx) => setMainFinanceWallet(tx, scope, id))
    revalidateFinancePaths()
    return { ok: true, id }
  } catch (error) {
    return ledgerError(error)
  }
}

export async function adjustBalance(
  walletId: string,
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  if (!walletId || typeof walletId !== "string")
    return safeError("Missing wallet id.")
  let parsed
  try {
    parsed = adjustmentSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    await setupForScope(scope)
    const occurredAt = parseDateTimeLocal(parsed.occurredAt)
    if (!occurredAt) return safeError("Enter a valid date and time.")
    const result = await prisma.$transaction((tx) =>
      adjustWalletBalance(tx, scope, {
        walletId,
        targetActualBalance: parseMoney(parsed.targetActualBalance),
        occurredAt,
        note: parsed.note,
        tagNames: parsed.tags,
      })
    )
    revalidateFinancePaths()
    return { ok: true, id: result.id ?? walletId }
  } catch (error) {
    return ledgerError(error)
  }
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

export async function createTransaction(
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  let parsed
  try {
    parsed = transactionFormSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    await setupForScope(scope)
    const occurredAt = parseDateTimeLocal(parsed.occurredAt)
    if (!occurredAt) return safeError("Enter a valid date and time.")
    const category = {
      categoryId: parsed.categoryId || null,
      newCategoryName: parsed.newCategoryName || null,
      newCategoryParentId: parsed.newCategoryParentId || null,
    }

    const transaction = await prisma.$transaction(async (tx) => {
      if (parsed.mode === "transfer") {
        const result = await createTransferTransaction(tx, scope, {
          sourceWalletId: parsed.sourceWalletId!,
          destinationWalletId: parsed.destinationWalletId!,
          sourceAmount: parseMoney(parsed.sourceAmount!),
          destinationAmount: parsed.destinationAmount
            ? parseMoney(parsed.destinationAmount)
            : null,
          category,
          occurredAt,
          note: parsed.note,
          tagNames: parsed.tags,
        })
        return result.id
      }
      const created = await createSingleTransaction(tx, scope, {
        walletId: parsed.walletId!,
        type: parsed.type!,
        amount: parseMoney(parsed.amount!),
        category,
        occurredAt,
        note: parsed.note,
        tagNames: parsed.tags,
      })
      return created.id
    })
    revalidateFinancePaths()
    return { ok: true, id: transaction }
  } catch (error) {
    return ledgerError(error)
  }
}

/** Sale-linked finance transactions are owned by the order; edit/cancel there. */
async function saleLinkedGuard(
  id: string
): Promise<FinanceActionResult | null> {
  const linked = await prisma.order.findFirst({
    where: { financeTransactionId: id },
    select: { id: true },
  })
  if (!linked) return null
  return safeError(
    "This transaction is linked to a commerce sale and cannot be edited or deleted here. Manage it from the order instead."
  )
}

export async function updateTransaction(
  id: string,
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  if (!id || typeof id !== "string") return safeError("Missing transaction id.")
  const linkedGuard = await saleLinkedGuard(id)
  if (linkedGuard) return linkedGuard
  let parsed
  try {
    parsed = transactionFormSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const occurredAt = parseDateTimeLocal(parsed.occurredAt)
    if (!occurredAt) return safeError("Enter a valid date and time.")
    const category = {
      categoryId: parsed.categoryId || null,
      newCategoryName: parsed.newCategoryName || null,
      newCategoryParentId: parsed.newCategoryParentId || null,
    }

    await prisma.$transaction(async (tx) => {
      if (parsed.mode === "transfer") {
        await updateFinanceTransaction(tx, scope, id, {
          sourceAmount: parseMoney(parsed.sourceAmount!),
          destinationAmount: parsed.destinationAmount
            ? parseMoney(parsed.destinationAmount)
            : null,
          category,
          occurredAt,
          note: parsed.note,
          tagNames: parsed.tags,
        })
      } else {
        await updateFinanceTransaction(tx, scope, id, {
          walletId: parsed.walletId!,
          type: parsed.type!,
          amount: parseMoney(parsed.amount!),
          category,
          occurredAt,
          note: parsed.note,
          tagNames: parsed.tags,
        })
      }
    })
    revalidateFinancePaths()
    return { ok: true, id }
  } catch (error) {
    return ledgerError(error)
  }
}

export async function deleteTransaction(
  id: string
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  if (!id || typeof id !== "string") return safeError("Missing transaction id.")
  const linkedGuard = await saleLinkedGuard(id)
  if (linkedGuard) return linkedGuard
  try {
    await prisma.$transaction((tx) => deleteFinanceTransaction(tx, scope, id))
    revalidateFinancePaths()
    return { ok: true, id }
  } catch (error) {
    return ledgerError(error)
  }
}

// ---------------------------------------------------------------------------
// Company categories
// ---------------------------------------------------------------------------

export async function createUserCategory(
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  const scope = scopeOf(session)
  let parsed
  try {
    parsed = categoryCreateSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    await setupForScope(scope)
    const categoryId = await prisma.$transaction((tx) =>
      resolveCategoryForCompany(tx, scope, {
        newCategoryName: parsed.name,
        newCategoryParentId: parsed.parentId || null,
      })
    )
    revalidateFinancePaths()
    return { ok: true, id: categoryId }
  } catch (error) {
    return ledgerError(error)
  }
}

export async function setCategoryHidden(
  categoryId: string,
  hidden: boolean
): Promise<FinanceActionResult> {
  const session = await requireFinanceFeature()
  if (!categoryId || typeof categoryId !== "string")
    return safeError("Missing category id.")
  try {
    const link = await prisma.membershipFinanceCategory.findFirst({
      where: { membershipId: session.membershipId, categoryId },
      include: { category: true },
    })
    if (!link) return safeError("Category not found.")
    if (
      hidden &&
      (RESERVED_SYSTEM_CATEGORY_NAMES as readonly string[]).includes(
        link.category.name
      )
    ) {
      return safeError(
        "This system category is required for transfers and adjustments and cannot be hidden."
      )
    }
    await prisma.membershipFinanceCategory.update({
      where: { id: link.id },
      data: { isHidden: hidden },
    })
    revalidateFinancePaths()
    return { ok: true, id: categoryId }
  } catch (error) {
    return ledgerError(error)
  }
}
