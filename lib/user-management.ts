import type { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import type { SortDirection } from "@/lib/table-query"

export type UserManagementSort =
  "name" | "email" | "createdAt" | "updatedAt" | "status"

export type UserManagementQuery = {
  query: string
  status: "all" | "active" | "disabled"
  role: string
  sort: UserManagementSort
  dir: SortDirection
  page: number
  pageSize: number
}

export type UserManagementRow = {
  id: string
  membershipId: string
  name: string
  email: string
  image: string | null
  disabled: boolean
  emailVerified: boolean
  createdAt: string
  updatedAt: string
  roles: Array<{ id: string; key: string; name: string; disabled: boolean }>
}

export type PagedResult<TRow> = {
  rows: TRow[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  from: number
  to: number
}

function result<TRow>(
  rows: TRow[],
  total: number,
  page: number,
  pageSize: number
): PagedResult<TRow> {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const start = (page - 1) * pageSize
  return {
    rows,
    total,
    page: Math.min(Math.max(page, 1), pageCount),
    pageSize,
    pageCount,
    from: total === 0 ? 0 : start + 1,
    to: total === 0 ? 0 : Math.min(start + rows.length, total),
  }
}

/**
 * Company members: one row per membership in the company, each with its
 * single role. `disabled` in the row means the membership (or the global
 * user) is disabled in this company.
 */
export async function getUsers(
  query: UserManagementQuery,
  companyId: string
): Promise<PagedResult<UserManagementRow>> {
  const conditions: Prisma.CompanyMembershipWhereInput[] = []
  if (query.query.trim()) {
    conditions.push({
      user: {
        OR: [
          { name: { contains: query.query.trim(), mode: "insensitive" } },
          { email: { contains: query.query.trim(), mode: "insensitive" } },
        ],
      },
    })
  }
  if (query.status === "active") {
    conditions.push({ disabled: false, user: { disabled: false } })
  }
  if (query.status === "disabled") {
    conditions.push({
      OR: [{ disabled: true }, { user: { disabled: true } }],
    })
  }
  if (query.role !== "all") {
    conditions.push({ role: { key: query.role } })
  }

  const where: Prisma.CompanyMembershipWhereInput = {
    companyId,
    ...(conditions.length ? { AND: conditions } : {}),
  }

  const dir = query.dir
  let orderBy: Prisma.CompanyMembershipOrderByWithRelationInput[] = [
    { id: "asc" },
  ]
  if (query.sort === "name") orderBy = [{ user: { name: dir } }, { id: "asc" }]
  if (query.sort === "email")
    orderBy = [{ user: { email: dir } }, { id: "asc" }]
  if (query.sort === "createdAt")
    orderBy = [{ user: { createdAt: dir } }, { id: "asc" }]
  if (query.sort === "updatedAt")
    orderBy = [{ user: { updatedAt: dir } }, { id: "asc" }]
  if (query.sort === "status") orderBy = [{ disabled: dir }, { id: "asc" }]

  const total = await prisma.companyMembership.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize

  const memberships = await prisma.companyMembership.findMany({
    where,
    orderBy,
    skip,
    take: query.pageSize,
    include: {
      user: true,
      role: true,
    },
  })

  const rows = memberships.map((membership) => ({
    id: membership.user.id,
    membershipId: membership.id,
    name: membership.user.name,
    email: membership.user.email,
    image: membership.user.image,
    disabled: membership.disabled || membership.user.disabled,
    emailVerified: membership.user.emailVerified,
    createdAt: membership.user.createdAt.toISOString(),
    updatedAt: membership.user.updatedAt.toISOString(),
    roles: [
      {
        id: membership.role.id,
        key: membership.role.key,
        name: membership.role.name,
        disabled: membership.role.disabled,
      },
    ],
  }))

  return result(rows, total, page, query.pageSize)
}

export async function getRoleOptions(companyId: string) {
  return prisma.role.findMany({
    where: { companyId },
    orderBy: { name: "asc" },
    select: { id: true, key: true, name: true, disabled: true },
  })
}

export async function countActiveAdmins(
  companyId: string,
  excludingUserId?: string
) {
  return prisma.companyMembership.count({
    where: {
      companyId,
      disabled: false,
      role: { key: "admin", disabled: false },
      user: {
        disabled: false,
        ...(excludingUserId ? { id: { not: excludingUserId } } : {}),
      },
    },
  })
}
