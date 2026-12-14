import { revalidatePath } from "next/cache"

import { Prisma } from "@prisma/client"

import { requireFeature, requirePlatformAdmin } from "@/lib/auth-session"
import { prisma } from "@/lib/db"
import { FinanceError } from "@/lib/finance/ledger"
import type { FinanceActionResult } from "@/lib/finance/mutations"
import {
  RESERVED_SYSTEM_CATEGORY_NAMES,
  categoryNameKey,
  normalizeCategoryName,
  normalizeFinanceTagSlug,
} from "@/lib/finance/normalize"
import {
  currencySchema,
  masterCategorySchema,
  masterFinanceTagSchema,
} from "@/lib/validations/finance"

/**
 * Admin reference-data mutations (currencies, master categories, master
 * tags), gated by the `finance-admin` feature. Merge/repoint operations are
 * intentionally out of scope for v1.
 */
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

function adminError(error: unknown): FinanceActionResult {
  if (error instanceof FinanceError) {
    return {
      ok: false,
      formError: error.message,
      fieldErrors: error.field ? { [error.field]: [error.message] } : undefined,
    }
  }
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return safeError("That value already exists.")
  }
  return safeError()
}

function revalidateAdminPaths() {
  revalidatePath("/admin/finance/currencies")
  revalidatePath("/admin/finance/currencies/[id]/edit", "page")
  revalidatePath("/admin/finance/categories")
  revalidatePath("/admin/finance/categories/[id]/edit", "page")
  revalidatePath("/admin/finance/tags")
  revalidatePath("/admin/finance/tags/[id]/edit", "page")
  revalidatePath("/finance/categories")
  revalidatePath("/finance/wallets")
  revalidatePath("/finance/transactions")
}

// ---------------------------------------------------------------------------
// Currencies
// ---------------------------------------------------------------------------

export async function createCurrency(
  input: unknown
): Promise<FinanceActionResult> {
  await requirePlatformAdmin()
  let parsed
  try {
    parsed = currencySchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  if (parsed.isDefault && !parsed.isActive) {
    return safeError("The default currency must be active.")
  }
  try {
    const currency = await prisma.$transaction(async (tx) => {
      if (parsed.isDefault) {
        await tx.financeCurrency.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        })
      }
      return tx.financeCurrency.create({ data: parsed })
    })
    revalidateAdminPaths()
    return { ok: true, id: currency.id }
  } catch (error) {
    return adminError(error)
  }
}

export async function updateCurrency(
  id: string,
  input: unknown
): Promise<FinanceActionResult> {
  await requirePlatformAdmin()
  if (!id || typeof id !== "string") return safeError("Missing currency id.")
  let parsed
  try {
    parsed = currencySchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const current = await prisma.financeCurrency.findUnique({
      where: { id },
    })
    if (!current) return safeError("Currency not found.")
    if (parsed.isDefault && !parsed.isActive) {
      return safeError("The default currency must be active.")
    }
    if (current.isDefault && !parsed.isDefault && !parsed.isActive) {
      return safeError(
        "This is the default currency. Choose another default (or keep it active) first."
      )
    }
    if (current.isDefault && !parsed.isDefault) {
      const otherDefault = await prisma.financeCurrency.count({
        where: { isDefault: true, id: { not: id } },
      })
      if (otherDefault === 0) {
        return safeError(
          "Set another currency as default before removing this default."
        )
      }
    }

    await prisma.$transaction(async (tx) => {
      if (parsed.isDefault) {
        await tx.financeCurrency.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        })
      }
      await tx.financeCurrency.update({ where: { id }, data: parsed })
    })
    revalidateAdminPaths()
    return { ok: true, id }
  } catch (error) {
    return adminError(error)
  }
}

export async function deleteCurrency(id: string): Promise<FinanceActionResult> {
  await requirePlatformAdmin()
  if (!id || typeof id !== "string") return safeError("Missing currency id.")
  try {
    const current = await prisma.financeCurrency.findUnique({
      where: { id },
      include: { _count: { select: { wallets: true } } },
    })
    if (!current) return safeError("Currency not found.")
    if (current._count.wallets > 0) {
      return safeError(
        `This currency is used by ${current._count.wallets} wallet(s). Deactivate it instead of deleting it.`
      )
    }
    if (current.isDefault) {
      return safeError("The default currency cannot be deleted.")
    }
    await prisma.financeCurrency.delete({ where: { id } })
    revalidateAdminPaths()
    return { ok: true, id }
  } catch (error) {
    return adminError(error)
  }
}

// ---------------------------------------------------------------------------
// Master categories
// ---------------------------------------------------------------------------

async function assertValidParent(
  parentId: string | null,
  categoryId: string | null,
  companyId: string
) {
  if (!parentId) return
  if (categoryId && parentId === categoryId) {
    throw new FinanceError("A category cannot be its own parent.", "parentId")
  }
  const parent = await prisma.financeCategory.findFirst({
    where: { id: parentId, companyId },
  })
  if (!parent) throw new FinanceError("Parent category not found.", "parentId")
  if (parent.parentId !== null) {
    throw new FinanceError(
      "Subcategories can only be nested inside a root category.",
      "parentId"
    )
  }
}

export async function createMasterCategory(
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFeature("finance-admin")
  let parsed
  try {
    parsed = masterCategorySchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const normalized = normalizeCategoryName(parsed.name)
    if (!normalized) return safeError("Category name is required.")
    const parentId = parsed.parentId || null
    await assertValidParent(parentId, null, session.companyId)
    const nameKey = categoryNameKey(parentId, normalized)
    const existing = await prisma.financeCategory.findFirst({
      where: { companyId: session.companyId, nameKey },
    })
    if (existing) {
      return safeError("A category with this name already exists here.")
    }
    const category = await prisma.financeCategory.create({
      data: {
        companyId: session.companyId,
        name: normalized,
        nameKey,
        parentId,
      },
    })
    revalidateAdminPaths()
    return { ok: true, id: category.id }
  } catch (error) {
    return adminError(error)
  }
}

export async function updateMasterCategory(
  id: string,
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFeature("finance-admin")
  if (!id || typeof id !== "string") return safeError("Missing category id.")
  let parsed
  try {
    parsed = masterCategorySchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const current = await prisma.financeCategory.findFirst({
      where: { id, companyId: session.companyId },
      include: { _count: { select: { children: true } } },
    })
    if (!current) return safeError("Category not found.")

    const normalized = normalizeCategoryName(parsed.name)
    if (!normalized) return safeError("Category name is required.")
    const parentId = parsed.parentId || null

    const isReserved = (
      RESERVED_SYSTEM_CATEGORY_NAMES as readonly string[]
    ).includes(current.name)
    if (isReserved && (normalized !== current.name || parentId !== null)) {
      return safeError(
        "System transfer/adjustment categories cannot be renamed or moved."
      )
    }
    if (current._count.children > 0 && parentId !== null) {
      return safeError(
        "This category has subcategories. Move or delete them before turning it into a subcategory."
      )
    }
    await assertValidParent(parentId, id, session.companyId)

    const nameKey = categoryNameKey(parentId, normalized)
    const conflict = await prisma.financeCategory.findFirst({
      where: { companyId: session.companyId, nameKey },
    })
    if (conflict && conflict.id !== id) {
      return safeError("A category with this name already exists here.")
    }

    await prisma.financeCategory.update({
      where: { id },
      data: { name: normalized, nameKey, parentId },
    })
    revalidateAdminPaths()
    return { ok: true, id }
  } catch (error) {
    return adminError(error)
  }
}

export async function deleteMasterCategory(
  id: string
): Promise<FinanceActionResult> {
  const session = await requireFeature("finance-admin")
  if (!id || typeof id !== "string") return safeError("Missing category id.")
  try {
    const current = await prisma.financeCategory.findFirst({
      where: { id, companyId: session.companyId },
      include: {
        _count: {
          select: { children: true, transactions: true },
        },
      },
    })
    if (!current) return safeError("Category not found.")
    if (current.isSystem) {
      return safeError("System categories cannot be deleted.")
    }
    if (current._count.children > 0) {
      return safeError(
        "This category has subcategories. Delete or move them first."
      )
    }
    if (current._count.transactions > 0) {
      return safeError(
        "This category is used by transactions and cannot be deleted."
      )
    }
    await prisma.financeCategory.delete({ where: { id } })
    revalidateAdminPaths()
    return { ok: true, id }
  } catch (error) {
    return adminError(error)
  }
}

// ---------------------------------------------------------------------------
// Master finance tags
// ---------------------------------------------------------------------------

export async function createMasterFinanceTag(
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFeature("finance-admin")
  let parsed
  try {
    parsed = masterFinanceTagSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const slug = normalizeFinanceTagSlug(parsed.slug)
    if (!slug) {
      return {
        ok: false,
        formError: "Enter a valid tag.",
        fieldErrors: { slug: ["Enter a valid tag."] },
      }
    }
    const existing = await prisma.financeTag.findFirst({
      where: { companyId: session.companyId, slug },
    })
    if (existing) return safeError("A tag with this slug already exists.")
    const tag = await prisma.financeTag.create({
      data: { companyId: session.companyId, slug },
    })
    revalidateAdminPaths()
    return { ok: true, id: tag.id }
  } catch (error) {
    return adminError(error)
  }
}

export async function updateMasterFinanceTag(
  id: string,
  input: unknown
): Promise<FinanceActionResult> {
  const session = await requireFeature("finance-admin")
  if (!id || typeof id !== "string") return safeError("Missing tag id.")
  let parsed
  try {
    parsed = masterFinanceTagSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const slug = normalizeFinanceTagSlug(parsed.slug)
    if (!slug) {
      return {
        ok: false,
        formError: "Enter a valid tag.",
        fieldErrors: { slug: ["Enter a valid tag."] },
      }
    }
    const current = await prisma.financeTag.findFirst({
      where: { id, companyId: session.companyId },
      select: { id: true },
    })
    if (!current) return safeError("Tag not found.")
    const conflict = await prisma.financeTag.findFirst({
      where: { companyId: session.companyId, slug },
    })
    if (conflict && conflict.id !== id) {
      return safeError("A tag with this slug already exists.")
    }
    await prisma.financeTag.update({ where: { id }, data: { slug } })
    revalidateAdminPaths()
    return { ok: true, id }
  } catch (error) {
    return adminError(error)
  }
}

export async function deleteMasterFinanceTag(
  id: string
): Promise<FinanceActionResult> {
  const session = await requireFeature("finance-admin")
  if (!id || typeof id !== "string") return safeError("Missing tag id.")
  try {
    const current = await prisma.financeTag.findFirst({
      where: { id, companyId: session.companyId },
      include: { _count: { select: { transactions: true } } },
    })
    if (!current) return safeError("Tag not found.")
    if (current._count.transactions > 0) {
      return safeError(
        "This tag is used by transactions and cannot be deleted."
      )
    }
    await prisma.financeTag.delete({ where: { id } })
    revalidateAdminPaths()
    return { ok: true, id }
  } catch (error) {
    return adminError(error)
  }
}
