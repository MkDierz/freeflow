"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"

import {
  ACTIVE_COMPANY_COOKIE,
  requireFeature,
  requirePlatformAdmin,
  requireSession,
} from "@/lib/auth/session"
import { provisionCompanyRoles } from "@/lib/companies/companies"
import { slugify } from "@/lib/content"
import { prisma } from "@/lib/db"
import type { ActionResult } from "@/lib/posts/mutations"
import {
  companyCreateSchema,
  companySettingsSchema,
} from "@/lib/validations/company"

function safeError(formError: string): ActionResult {
  return { ok: false, formError }
}

function validationError(error: unknown): ActionResult {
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
  return safeError("Something went wrong. Please try again.")
}

async function setActiveCompanyCookie(companyId: string) {
  const store = await cookies()
  store.set(ACTIVE_COMPANY_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
}

async function uniqueCompanySlug(base: string, excludeId?: string) {
  const root = slugify(base) || `company-${Date.now().toString(36)}`
  let candidate = root
  let suffix = 2
  for (;;) {
    const existing = await prisma.company.findUnique({
      where: { slug: candidate },
      select: { id: true },
    })
    if (!existing || existing.id === excludeId) return candidate
    candidate = `${root}-${suffix}`
    suffix += 1
  }
}

export async function createCompany(input: unknown): Promise<ActionResult> {
  const session = await requireSession()

  let parsed
  try {
    parsed = companyCreateSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }

  try {
    const slug = await uniqueCompanySlug(parsed.name)
    const company = await prisma.$transaction(async (tx) => {
      const created = await tx.company.create({
        data: {
          name: parsed.name,
          slug,
          blogDisplayName: parsed.name,
          blogVisibility: "PUBLIC",
        },
      })
      const roles = await provisionCompanyRoles(tx, created.id)
      await tx.companyMembership.create({
        data: {
          userId: session.user.id,
          companyId: created.id,
          roleId: roles.admin.id,
        },
      })
      return created
    })
    await setActiveCompanyCookie(company.id)
    revalidatePath("/", "layout")
    return { ok: true, id: company.id, slug: company.slug }
  } catch {
    return safeError("Unable to create the company. Please try again.")
  }
}

export async function setActiveCompany(
  companyId: string
): Promise<ActionResult> {
  const session = await requireSession()
  if (!companyId || typeof companyId !== "string")
    return safeError("Missing company id.")

  const membership = await prisma.companyMembership.findFirst({
    where: {
      userId: session.user.id,
      companyId,
      disabled: false,
      company: { disabled: false },
      role: { disabled: false },
    },
    select: { id: true },
  })
  if (!membership) return safeError("You are not a member of that company.")

  await setActiveCompanyCookie(companyId)
  revalidatePath("/", "layout")
  return { ok: true, id: companyId }
}

export async function updateCompanySettings(
  input: unknown
): Promise<ActionResult> {
  const session = await requireFeature("company-settings")

  let parsed
  try {
    parsed = companySettingsSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }

  try {
    const slug = await uniqueCompanySlug(parsed.slug, session.companyId)
    await prisma.company.update({
      where: { id: session.companyId },
      data: {
        name: parsed.name,
        slug,
        blogVisibility: parsed.blogVisibility,
        blogDisplayName: parsed.blogDisplayName,
        blogDescription: parsed.blogDescription,
        logoUrl: parsed.logoUrl,
        updatedAt: new Date(),
      },
    })
    revalidatePath("/admin/company")
    revalidatePath("/company/[slug]", "page")
    revalidatePath("/company/[slug]/[postSlug]", "page")
    revalidatePath("/sitemap.xml")
    revalidatePath("/", "layout")
    return { ok: true, id: session.companyId, slug }
  } catch {
    return safeError("Unable to save company settings.")
  }
}

/** Add an already-registered user to the active company by email (v1 invite). */
export async function addMember(
  email: string,
  roleId: string
): Promise<ActionResult> {
  const session = await requireFeature("users")
  const normalizedEmail = email?.trim().toLowerCase()
  if (!normalizedEmail) return safeError("Enter an email address.")
  if (!roleId || typeof roleId !== "string") return safeError("Choose a role.")

  try {
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, disabled: true },
    })
    if (!user) {
      return safeError(
        "No registered user with that email. Ask them to register first."
      )
    }

    const role = await prisma.role.findFirst({
      where: { id: roleId, companyId: session.companyId, disabled: false },
      select: { id: true },
    })
    if (!role) return safeError("Invalid role selection.")

    const existing = await prisma.companyMembership.findFirst({
      where: { userId: user.id, companyId: session.companyId },
      select: { id: true },
    })
    if (existing) return safeError("That user is already a member.")

    await prisma.companyMembership.create({
      data: {
        userId: user.id,
        companyId: session.companyId,
        roleId: role.id,
        disabled: user.disabled,
      },
    })
    revalidatePath("/admin/members")
    revalidatePath("/", "layout")
    return { ok: true, id: user.id }
  } catch {
    return safeError("Unable to add the member.")
  }
}

/** Platform-only: enable/disable a whole company. */
export async function setCompanyDisabled(
  companyId: string,
  disabled: boolean
): Promise<ActionResult> {
  await requirePlatformAdmin()
  if (!companyId || typeof companyId !== "string")
    return safeError("Missing company id.")
  await prisma.company.update({
    where: { id: companyId },
    data: { disabled, updatedAt: new Date() },
  })
  revalidatePath("/platform/companies")
  revalidatePath("/", "layout")
  return { ok: true, id: companyId }
}
