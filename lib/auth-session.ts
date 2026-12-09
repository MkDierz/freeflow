import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"

const ADMIN_ROLE = "admin"

export type FeatureKey =
  | "posts"
  | "tags"
  | "dashboard"
  | "users"
  | "roles"
  | "features"
  | "finance-admin"

async function getSession() {
  return auth.api.getSession({ headers: await headers() })
}

export async function requireSession() {
  const session = await getSession()
  if (!session) redirect("/login")

  const appUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { disabled: true },
  })
  if (appUser?.disabled) redirect("/login?disabled=1")
  return session
}

export async function getPermissions(userId: string) {
  const userRoles = await prisma.userRole.findMany({
    where: { userId, role: { disabled: false } },
    include: {
      role: { include: { features: { include: { feature: true } } } },
    },
  })

  const roles = new Set<string>()
  const features = new Set<string>()
  for (const userRole of userRoles) {
    roles.add(userRole.role.key)
    for (const roleFeature of userRole.role.features) {
      features.add(roleFeature.feature.key)
    }
  }

  return { roles: [...roles], features: [...features] }
}

async function hasRole(userId: string, roleKey: string) {
  const permissions = await getPermissions(userId)
  return permissions.roles.includes(roleKey)
}

export async function isAdmin(userId: string) {
  return hasRole(userId, ADMIN_ROLE)
}

export async function requireFeature(featureKey: FeatureKey) {
  const session = await requireSession()
  const permissions = await getPermissions(session.user.id)
  if (!permissions.features.includes(featureKey))
    redirect("/dashboard?admin-required=1")
  return session
}

export async function requireWriterFeature(featureKey: FeatureKey) {
  return requireFeature(featureKey)
}
