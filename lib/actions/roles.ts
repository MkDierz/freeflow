"use server"

import { revalidatePath } from "next/cache"
import type { Prisma } from "@prisma/client"

import { requireFeature } from "@/lib/auth/session"
import { slugify } from "@/lib/content"
import { prisma } from "@/lib/db"
import type { ActionResult } from "@/lib/posts/mutations"
import { normalizeRoleInput, roleInputSchema } from "@/lib/validations/role"

function safeError(
  formError = "Something went wrong. Please try again."
): ActionResult {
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
  return safeError()
}

function revalidateRolePaths() {
  revalidatePath("/admin/roles")
  revalidatePath("/admin/members")
  revalidatePath("/platform/features")
  revalidatePath("/dashboard")
  revalidatePath("/", "layout")
}

async function uniqueRoleKey(
  companyId: string,
  base: string,
  excludeId?: string
) {
  const root = slugify(base) || `role-${Date.now().toString(36)}`
  let candidate = root
  let suffix = 2
  for (;;) {
    const existing = await prisma.role.findFirst({
      where: { companyId, key: candidate },
      select: { id: true },
    })
    if (!existing || existing.id === excludeId) return candidate
    candidate = `${root}-${suffix}`
    suffix += 1
  }
}

async function validFeatureIds(featureIds: string[]) {
  const uniqueIds = [...new Set(featureIds.filter(Boolean))]
  if (!uniqueIds.length) return []
  const found = await prisma.feature.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  })
  if (found.length !== uniqueIds.length) throw new Error("Invalid feature")
  return uniqueIds
}

export async function createRole(input: unknown): Promise<ActionResult> {
  const session = await requireFeature("roles")

  let parsed
  try {
    parsed = normalizeRoleInput(roleInputSchema.parse(input))
  } catch (error) {
    return validationError(error)
  }

  try {
    const featureIds = await validFeatureIds(parsed.featureIds)
    const key = await uniqueRoleKey(
      session.companyId,
      parsed.key || parsed.name
    )
    const role = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const created = await tx.role.create({
          data: {
            companyId: session.companyId,
            key,
            name: parsed.name,
            description: parsed.description || null,
            disabled: parsed.disabled,
          },
        })
        if (featureIds.length) {
          await tx.roleFeature.createMany({
            data: featureIds.map((featureId) => ({
              roleId: created.id,
              featureId,
            })),
          })
        }
        return created
      }
    )
    revalidateRolePaths()
    return { ok: true, id: role.id, slug: role.key }
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid feature")
      return safeError("Invalid feature selection.")
    return safeError()
  }
}

export async function updateRole(
  id: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireFeature("roles")
  if (!id || typeof id !== "string") return safeError("Missing role id.")

  let parsed
  try {
    parsed = normalizeRoleInput(roleInputSchema.parse(input))
  } catch (error) {
    return validationError(error)
  }

  try {
    const current = await prisma.role.findFirst({
      where: { id, companyId: session.companyId },
      include: { features: true },
    })
    if (!current) return safeError("Role not found.")

    const featureIds = await validFeatureIds(parsed.featureIds)
    const data = {
      name: parsed.name,
      description: parsed.description || null,
      disabled: parsed.disabled,
      // `key` is immutable after creation.
    }
    const currentFeatureIds = current.features
      .map((item) => item.featureId)
      .sort()
    const nextFeatureIds = [...featureIds].sort()
    const mappingChanged =
      currentFeatureIds.join("\n") !== nextFeatureIds.join("\n")
    const metadataChanged = Object.entries(data).some(
      ([key, value]) => current[key as keyof typeof current] !== value
    )
    const actualChange = metadataChanged || mappingChanged

    if (actualChange) {
      await prisma.$transaction(async (tx) => {
        await tx.role.update({
          where: { id },
          data: { ...data, updatedAt: new Date() },
        })
        if (mappingChanged) {
          await tx.roleFeature.deleteMany({ where: { roleId: id } })
          if (featureIds.length) {
            await tx.roleFeature.createMany({
              data: featureIds.map((featureId) => ({ roleId: id, featureId })),
            })
          }
        }
      })
    }

    revalidateRolePaths()
    return { ok: true, id, slug: current.key }
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid feature")
      return safeError("Invalid feature selection.")
    return safeError()
  }
}

export async function setRoleDisabled(
  id: string,
  disabled: boolean
): Promise<ActionResult> {
  const session = await requireFeature("roles")
  if (!id || typeof id !== "string") return safeError("Missing role id.")

  const current = await prisma.role.findFirst({
    where: { id, companyId: session.companyId },
  })
  if (!current) return safeError("Role not found.")
  if (current.disabled === disabled) return { ok: true, id }

  await prisma.role.update({
    where: { id },
    data: { disabled, updatedAt: new Date() },
  })
  revalidateRolePaths()
  return { ok: true, id }
}

export async function deleteRole(id: string): Promise<ActionResult> {
  const session = await requireFeature("roles")
  if (!id || typeof id !== "string") return safeError("Missing role id.")

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.role.findFirst({
        where: { id, companyId: session.companyId },
        include: { _count: { select: { memberships: true } } },
      })
      if (!current) throw new Error("Role not found.")
      if (current._count.memberships > 0) {
        throw new Error(
          `Cannot delete role: ${current._count.memberships} member${current._count.memberships === 1 ? "" : "s"} still assigned.`
        )
      }
      await tx.roleFeature.deleteMany({ where: { roleId: id } })
      await tx.role.delete({ where: { id } })
    })
  } catch (error) {
    return safeError(
      error instanceof Error ? error.message : "Unable to delete role."
    )
  }

  revalidateRolePaths()
  return { ok: true, id }
}
