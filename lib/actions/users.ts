"use server"

import { revalidatePath } from "next/cache"

import { requireFeature } from "@/lib/auth-session"
import { prisma } from "@/lib/db"
import type { ActionResult } from "@/lib/posts"
import { countActiveAdmins } from "@/lib/user-management"

function safeError(formError: string): ActionResult {
  return { ok: false, formError }
}

class UserRoleMutationError extends Error {}

function revalidateUserRolePaths() {
  revalidatePath("/admin/users")
  revalidatePath("/admin/roles")
  revalidatePath("/admin/features")
  revalidatePath("/dashboard")
  revalidatePath("/", "layout")
}

export async function setUserRoles(
  userId: string,
  roleIds: string[]
): Promise<ActionResult> {
  const session = await requireFeature("users")
  if (!userId || typeof userId !== "string")
    return safeError("Missing user id.")
  if (userId === session.user.id) {
    return safeError("You cannot change your own account roles.")
  }
  if (
    !Array.isArray(roleIds) ||
    roleIds.some((roleId) => typeof roleId !== "string" || !roleId)
  ) {
    return safeError("Invalid role selection.")
  }

  const nextRoleIds = [...new Set(roleIds)]

  try {
    const changed = await prisma.$transaction(async (tx) => {
      // Repeat the self check inside the mutation boundary; never rely on UI hiding.
      if (userId === session.user.id) {
        throw new UserRoleMutationError(
          "You cannot change your own account roles."
        )
      }

      const current = await tx.user.findUnique({
        where: { id: userId },
        include: { roles: true },
      })
      if (!current) throw new UserRoleMutationError("User not found.")

      const validRoles = nextRoleIds.length
        ? await tx.role.findMany({
            where: { id: { in: nextRoleIds } },
            select: { id: true },
          })
        : []
      if (validRoles.length !== nextRoleIds.length) {
        throw new UserRoleMutationError("Invalid role selection.")
      }

      const currentRoleIds = current.roles.map((item) => item.roleId).sort()
      const sortedNextRoleIds = [...nextRoleIds].sort()
      const rolesChanged =
        currentRoleIds.join("\n") !== sortedNextRoleIds.join("\n")
      if (!rolesChanged) return false

      const adminRole = await tx.role.findUnique({
        where: { key: "admin" },
        select: { id: true, disabled: true },
      })
      const removingAdmin =
        Boolean(adminRole) &&
        !adminRole?.disabled &&
        current.roles.some((item) => item.roleId === adminRole?.id) &&
        !nextRoleIds.includes(adminRole?.id ?? "")

      if (removingAdmin && !current.disabled && adminRole) {
        const remainingAdmins = await tx.userRole.count({
          where: {
            roleId: adminRole.id,
            userId: { not: userId },
            user: { disabled: false },
          },
        })
        if (remainingAdmins === 0) {
          throw new UserRoleMutationError(
            "Cannot remove the last active admin."
          )
        }
      }

      await tx.userRole.deleteMany({ where: { userId } })
      if (nextRoleIds.length) {
        await tx.userRole.createMany({
          data: nextRoleIds.map((roleId) => ({ userId, roleId })),
        })
      }
      await tx.user.update({
        where: { id: userId },
        data: { updatedAt: new Date() },
      })
      return true
    })

    if (!changed) return { ok: true, id: userId }
  } catch (error) {
    if (error instanceof UserRoleMutationError) return safeError(error.message)
    return safeError("Unable to update user roles.")
  }

  revalidateUserRolePaths()
  return { ok: true, id: userId }
}

export async function setUserDisabled(
  userId: string,
  disabled: boolean
): Promise<ActionResult> {
  const session = await requireFeature("users")
  if (!userId || typeof userId !== "string")
    return safeError("Missing user id.")

  const current = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: { include: { role: true }, where: { role: { key: "admin" } } },
    },
  })
  if (!current) return safeError("User not found.")

  if (disabled && current.id === session.user.id) {
    return safeError("You cannot disable your own account.")
  }

  if (disabled && !current.disabled && current.roles.length > 0) {
    const remainingAdmins = await countActiveAdmins(userId)
    if (remainingAdmins === 0) {
      return safeError("Cannot disable the last active admin.")
    }
  }

  if (current.disabled === disabled) return { ok: true, id: userId }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { disabled } })
    if (disabled) await tx.session.deleteMany({ where: { userId } })
  })

  revalidatePath("/admin/users")
  revalidatePath("/dashboard")
  revalidatePath("/", "layout")
  return { ok: true, id: userId }
}
