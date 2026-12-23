import type { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import type { SortDirection } from "@/lib/table-query"

export type RoleManagementSort =
  | "name"
  | "key"
  | "createdAt"
  | "updatedAt"
  | "status"
  | "featureCount"
  | "userCount"

export type RoleManagementQuery = {
  query: string
  status: "all" | "active" | "disabled"
  sort: RoleManagementSort
  dir: SortDirection
  page: number
  pageSize: number
}

export type RoleManagementRow = {
  id: string
  key: string
  name: string
  description: string | null
  disabled: boolean
  createdAt: string
  updatedAt: string
  featureCount: number
  userCount: number
  features: Array<{ id: string; key: string; name: string }>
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

function paged<TRow>(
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
    page,
    pageSize,
    pageCount,
    from: total === 0 ? 0 : start + 1,
    to: total === 0 ? 0 : Math.min(start + rows.length, total),
  }
}

export async function getRoles(
  query: RoleManagementQuery,
  companyId: string
): Promise<PagedResult<RoleManagementRow>> {
  const where: Prisma.RoleWhereInput = { companyId }
  if (query.query.trim()) {
    where.OR = [
      { name: { contains: query.query.trim(), mode: "insensitive" } },
      { key: { contains: query.query.trim(), mode: "insensitive" } },
      { description: { contains: query.query.trim(), mode: "insensitive" } },
    ]
  }
  if (query.status === "active") where.disabled = false
  if (query.status === "disabled") where.disabled = true

  const total = await prisma.role.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize

  const dir = query.dir
  let orderBy: Prisma.RoleOrderByWithRelationInput[] = [{ id: "asc" }]
  if (query.sort === "name") orderBy = [{ name: dir }, { id: "asc" }]
  if (query.sort === "key") orderBy = [{ key: dir }, { id: "asc" }]
  if (query.sort === "createdAt") orderBy = [{ createdAt: dir }, { id: "asc" }]
  if (query.sort === "updatedAt") orderBy = [{ updatedAt: dir }, { id: "asc" }]
  if (query.sort === "status") orderBy = [{ disabled: dir }, { id: "asc" }]
  if (query.sort === "featureCount")
    orderBy = [{ features: { _count: dir } }, { id: "asc" }]
  if (query.sort === "userCount")
    orderBy = [{ memberships: { _count: dir } }, { id: "asc" }]

  const roles = await prisma.role.findMany({
    where,
    skip,
    take: query.pageSize,
    orderBy,
    include: {
      features: {
        include: { feature: true },
        orderBy: { feature: { name: "asc" } },
      },
      _count: { select: { memberships: true, features: true } },
    },
  })

  const rows = roles.map((role) => ({
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description,
    disabled: role.disabled,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
    featureCount: role._count.features,
    userCount: role._count.memberships,
    features: role.features.map((item) => ({
      id: item.feature.id,
      key: item.feature.key,
      name: item.feature.name,
    })),
  }))

  return paged(rows, total, page, query.pageSize)
}

export async function getFeatureOptions() {
  return prisma.feature.findMany({
    orderBy: { name: "asc" },
    select: { id: true, key: true, name: true, description: true },
  })
}

export async function getRoleForEdit(companyId: string, id: string) {
  return prisma.role.findFirst({
    where: { id, companyId },
    include: { features: true, _count: { select: { memberships: true } } },
  })
}
