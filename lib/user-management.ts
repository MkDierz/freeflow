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

export async function getUsers(
  query: UserManagementQuery
): Promise<PagedResult<UserManagementRow>> {
  const where: Prisma.UserWhereInput = {}
  if (query.query.trim()) {
    where.OR = [
      { name: { contains: query.query.trim(), mode: "insensitive" } },
      { email: { contains: query.query.trim(), mode: "insensitive" } },
    ]
  }
  if (query.status === "active") where.disabled = false
  if (query.status === "disabled") where.disabled = true
  if (query.role !== "all")
    where.roles = { some: { role: { key: query.role } } }

  const dir = query.dir
  let orderBy: Prisma.UserOrderByWithRelationInput[] = [{ id: "asc" }]
  if (query.sort === "name") orderBy = [{ name: dir }, { id: "asc" }]
  if (query.sort === "email") orderBy = [{ email: dir }, { id: "asc" }]
  if (query.sort === "createdAt") orderBy = [{ createdAt: dir }, { id: "asc" }]
  if (query.sort === "updatedAt") orderBy = [{ updatedAt: dir }, { id: "asc" }]
  if (query.sort === "status") orderBy = [{ disabled: dir }, { id: "asc" }]

  const total = await prisma.user.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize

  const users = await prisma.user.findMany({
    where,
    orderBy,
    skip,
    take: query.pageSize,
    include: {
      roles: {
        include: { role: true },
        orderBy: { role: { name: "asc" } },
      },
    },
  })

  const rows = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    disabled: user.disabled,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    roles: user.roles.map((item) => ({
      id: item.role.id,
      key: item.role.key,
      name: item.role.name,
      disabled: item.role.disabled,
    })),
  }))

  return result(rows, total, page, query.pageSize)
}

export async function getRoleOptions() {
  return prisma.role.findMany({
    orderBy: { name: "asc" },
    select: { id: true, key: true, name: true, disabled: true },
  })
}

export async function countActiveAdmins(excludingUserId?: string) {
  const adminRole = await prisma.role.findUnique({ where: { key: "admin" } })
  if (!adminRole || adminRole.disabled) return 0
  return prisma.userRole.count({
    where: {
      roleId: adminRole.id,
      user: {
        disabled: false,
        ...(excludingUserId ? { id: { not: excludingUserId } } : {}),
      },
    },
  })
}
