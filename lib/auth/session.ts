import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"

import { auth } from "@/lib/auth/server"
import { prisma } from "@/lib/db"

export const ACTIVE_COMPANY_COOKIE = "active_company_id"

export type FeatureKey =
  | "posts"
  | "tags"
  | "dashboard"
  | "users"
  | "roles"
  | "features"
  | "finance"
  | "finance-admin"
  | "company-settings"
  | "companies"
  | "offerings"
  | "orders"
  | "tasks"
  | "payments"

export type TenantCompany = {
  id: string
  name: string
  slug: string
  blogVisibility: "PUBLIC" | "PRIVATE" | "DISABLED"
  blogDisplayName: string | null
  blogDescription: string | null
  logoUrl: string | null
}

export type TenantContext = {
  userId: string
  membershipId: string
  companyId: string
  company: TenantCompany
  roleId: string
  roleKey: string
  roles: string[]
  features: string[]
  isCompanyAdmin: boolean
  isPlatformAdmin: boolean
}

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>

/** Session augmented with the resolved active-company tenant context. */
export type AuthedTenant = Session & {
  tenant: TenantContext
  companyId: string
  membershipId: string
}

/** Session for platform (super-admin) routes; tenant may be absent. */
export type PlatformSession = Session & {
  tenant: TenantContext | null
  isPlatformAdmin: boolean
}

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

/**
 * Best-effort session for public UI (never redirects). Disabled users count
 * as signed out, matching requireSession semantics. Reads request headers,
 * so callers (and their routes) render dynamically.
 */
export async function getPublicSession() {
  const session = await getSession()
  if (!session) return null

  const appUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { disabled: true },
  })
  if (appUser?.disabled) return null
  return session
}

async function resolveTenantContext(
  userId: string
): Promise<TenantContext | null> {
  const appUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { disabled: true, isPlatformAdmin: true },
  })
  if (!appUser || appUser.disabled) return null

  const memberships = await prisma.companyMembership.findMany({
    where: {
      userId,
      disabled: false,
      company: { disabled: false },
      role: { disabled: false },
    },
    include: {
      company: true,
      role: { include: { features: { include: { feature: true } } } },
    },
    orderBy: { createdAt: "asc" },
  })
  if (!memberships.length) return null

  const cookieStore = await cookies()
  const activeCompanyId = cookieStore.get(ACTIVE_COMPANY_COOKIE)?.value
  const membership =
    memberships.find((item) => item.companyId === activeCompanyId) ??
    memberships[0]

  const features = membership.role.features.map((item) => item.feature.key)
  return {
    userId,
    membershipId: membership.id,
    companyId: membership.companyId,
    company: {
      id: membership.company.id,
      name: membership.company.name,
      slug: membership.company.slug,
      blogVisibility: membership.company.blogVisibility,
      blogDisplayName: membership.company.blogDisplayName,
      blogDescription: membership.company.blogDescription,
      logoUrl: membership.company.logoUrl,
    },
    roleId: membership.roleId,
    roleKey: membership.role.key,
    roles: [membership.role.key],
    features,
    isCompanyAdmin: membership.role.key === "admin",
    isPlatformAdmin: appUser.isPlatformAdmin,
  }
}

/** Tenant context for the signed-in user (redirects to login when signed out). */
export async function getTenantContext(): Promise<TenantContext | null> {
  const session = await requireSession()
  return resolveTenantContext(session.user.id)
}

/** Signed-in session + active-company tenant; users without a company go to onboarding. */
export async function requireTenant(): Promise<AuthedTenant> {
  const session = await requireSession()
  const tenant = await resolveTenantContext(session.user.id)
  if (!tenant) redirect("/onboarding")
  return {
    ...session,
    tenant,
    companyId: tenant.companyId,
    membershipId: tenant.membershipId,
  }
}

export async function requireFeature(
  featureKey: FeatureKey
): Promise<AuthedTenant> {
  const session = await requireTenant()
  if (!session.tenant.features.includes(featureKey))
    redirect("/dashboard?admin-required=1")
  return session
}

export async function requireWriterFeature(
  featureKey: FeatureKey
): Promise<AuthedTenant> {
  return requireFeature(featureKey)
}

export async function requireFinanceFeature(): Promise<AuthedTenant> {
  return requireFeature("finance")
}

export async function requireCommerceFeature(
  featureKey: "offerings" | "orders" | "tasks" | "payments"
): Promise<AuthedTenant> {
  return requireFeature(featureKey)
}

export async function requirePlatformAdmin(): Promise<PlatformSession> {
  const session = await requireSession()
  const appUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isPlatformAdmin: true },
  })
  if (!appUser?.isPlatformAdmin) redirect("/dashboard?admin-required=1")
  const tenant = await resolveTenantContext(session.user.id)
  return { ...session, tenant, isPlatformAdmin: true }
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isPlatformAdmin: true },
  })
  return user?.isPlatformAdmin === true
}

/**
 * Permissions within a company (the active company when omitted): the single
 * membership role's key + its enabled features.
 */
export async function getPermissions(
  userId: string,
  companyId?: string
): Promise<{ roles: string[]; features: string[] }> {
  const tenant = companyId
    ? await resolveTenantForCompany(userId, companyId)
    : await resolveTenantContext(userId)
  if (!tenant) return { roles: [], features: [] }
  return { roles: tenant.roles, features: tenant.features }
}

async function resolveTenantForCompany(
  userId: string,
  companyId: string
): Promise<TenantContext | null> {
  const membership = await prisma.companyMembership.findFirst({
    where: {
      userId,
      companyId,
      disabled: false,
      company: { disabled: false },
      role: { disabled: false },
    },
    include: {
      company: true,
      role: { include: { features: { include: { feature: true } } } },
    },
  })
  if (!membership) return null
  const appUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { isPlatformAdmin: true },
  })
  return {
    userId,
    membershipId: membership.id,
    companyId: membership.companyId,
    company: {
      id: membership.company.id,
      name: membership.company.name,
      slug: membership.company.slug,
      blogVisibility: membership.company.blogVisibility,
      blogDisplayName: membership.company.blogDisplayName,
      blogDescription: membership.company.blogDescription,
      logoUrl: membership.company.logoUrl,
    },
    roleId: membership.roleId,
    roleKey: membership.role.key,
    roles: [membership.role.key],
    features: membership.role.features.map((item) => item.feature.key),
    isCompanyAdmin: membership.role.key === "admin",
    isPlatformAdmin: appUser?.isPlatformAdmin === true,
  }
}

/** Company-admin check within a company (the active company when omitted). */
export async function isAdmin(
  userId: string,
  companyId?: string
): Promise<boolean> {
  const permissions = await getPermissions(userId, companyId)
  return permissions.roles.includes("admin")
}

/** Companies the user actively belongs to, for the workspace switcher. */
export async function getUserCompanies(userId: string) {
  const memberships = await prisma.companyMembership.findMany({
    where: {
      userId,
      disabled: false,
      company: { disabled: false },
      role: { disabled: false },
    },
    include: { company: { select: { id: true, name: true, slug: true } } },
    orderBy: { createdAt: "asc" },
  })
  return memberships.map((membership) => ({
    id: membership.company.id,
    name: membership.company.name,
    slug: membership.company.slug,
    membershipId: membership.id,
  }))
}
