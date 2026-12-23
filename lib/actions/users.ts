"use server"

import { revalidatePath } from "next/cache"

import { requireFeature } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import type { ActionResult } from "@/lib/posts/mutations"
import { countActiveAdmins } from "@/lib/access/users"

function safeError(formError: string): ActionResult {
  return { ok: false, formError }
}

class MemberMutationError extends Error {}

function revalidateMemberPaths() {
  revalidatePath("/admin/members")
  revalidatePath("/admin/roles")
  revalidatePath("/platform/features")
  revalidatePath("/dashboard")
  revalidatePath("/", "layout")
}

/** Set (replace) a member's single role within the active company. */
export async function setMemberRole(
  userId: string,
  roleId: string
): Promise<ActionResult> {
  const session = await requireFeature("users")
  if (!userId || typeof userId !== "string")
    return safeError("Missing user id.")
  if (!roleId || typeof roleId !== "string")
    return safeError("Invalid role selection.")
  if (userId === session.user.id) {
    return safeError("You cannot change your own account roles.")
  }

  try {
    const changed = await prisma.$transaction(async (tx) => {
      if (userId === session.user.id) {
        throw new MemberMutationError(
          "You cannot change your own account roles."
        )
      }

      const membership = await tx.companyMembership.findFirst({
        where: { userId, companyId: session.companyId },
        include: { role: true, user: true },
      })
      if (!membership) throw new MemberMutationError("Member not found.")
      if (membership.roleId === roleId) return false

      const nextRole = await tx.role.findFirst({
        where: { id: roleId, companyId: session.companyId },
        select: { id: true, key: true },
      })
      if (!nextRole) {
        throw new MemberMutationError("Invalid role selection.")
      }

      const removingAdmin =
        membership.role.key === "admin" && nextRole.key !== "admin"
      if (
        removingAdmin &&
        !membership.disabled &&
        !membership.user.disabled &&
        !membership.role.disabled
      ) {
        const remainingAdmins = await tx.companyMembership.count({
          where: {
            companyId: session.companyId,
            disabled: false,
            role: { key: "admin", disabled: false },
            user: { disabled: false },
            userId: { not: userId },
          },
        })
        if (remainingAdmins === 0) {
          throw new MemberMutationError(
            "Cannot remove the last active admin of this company."
          )
        }
      }

      await tx.companyMembership.update({
        where: { id: membership.id },
        data: { roleId, updatedAt: new Date() },
      })
      return true
    })

    if (!changed) return { ok: true, id: userId }
  } catch (error) {
    if (error instanceof MemberMutationError) return safeError(error.message)
    return safeError("Unable to update member role.")
  }

  revalidateMemberPaths()
  return { ok: true, id: userId }
}

/**
 * Enable/disable a membership within the active company (the global user
 * account is untouched — other companies are unaffected).
 */
export async function setUserDisabled(
  userId: string,
  disabled: boolean
): Promise<ActionResult> {
  const session = await requireFeature("users")
  if (!userId || typeof userId !== "string")
    return safeError("Missing user id.")

  const membership = await prisma.companyMembership.findFirst({
    where: { userId, companyId: session.companyId },
    include: { role: true, user: true },
  })
  if (!membership) return safeError("Member not found.")

  if (disabled && membership.userId === session.user.id) {
    return safeError("You cannot disable your own membership.")
  }

  if (
    disabled &&
    !membership.disabled &&
    !membership.user.disabled &&
    membership.role.key === "admin" &&
    !membership.role.disabled
  ) {
    const remainingAdmins = await countActiveAdmins(session.companyId, userId)
    if (remainingAdmins === 0) {
      return safeError("Cannot disable the last active admin of this company.")
    }
  }

  if (membership.disabled === disabled) return { ok: true, id: userId }

  await prisma.companyMembership.update({
    where: { id: membership.id },
    data: { disabled, updatedAt: new Date() },
  })

  revalidatePath("/admin/members")
  revalidatePath("/dashboard")
  revalidatePath("/", "layout")
  return { ok: true, id: userId }
}
