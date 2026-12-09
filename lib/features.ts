import type { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import type { SortDirection } from "@/lib/table-query"

export type FeatureManagementSort =
  "name" | "key" | "createdAt" | "updatedAt" | "roleCount"

export type FeatureManagementQuery = {
  query: string
  sort: FeatureManagementSort
  dir: SortDirection
  page: number
  pageSize: number
}

export type FeatureManagementRow = {
  id: string
  key: string
  name: string
  description: string | null
  createdAt: string
  updatedAt: string
  roleCount: number
  roles: Array<{ id: string; key: string; name: string; disabled: boolean }>
}

function result<TRow>(
  rows: TRow[],
  total: number,
  page: number,
  pageSize: number
) {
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

export async function getFeatureManagement(query: FeatureManagementQuery) {
  const where: Prisma.FeatureWhereInput = {}
  if (query.query.trim()) {
    where.OR = [
      { name: { contains: query.query.trim(), mode: "insensitive" } },
      { key: { contains: query.query.trim(), mode: "insensitive" } },
      { description: { contains: query.query.trim(), mode: "insensitive" } },
    ]
  }

  const dir = query.dir
  let orderBy: Prisma.FeatureOrderByWithRelationInput[] = [
    { name: dir },
    { id: "asc" },
  ]
  if (query.sort === "key") orderBy = [{ key: dir }, { id: "asc" }]
  if (query.sort === "createdAt") orderBy = [{ createdAt: dir }, { id: "asc" }]
  if (query.sort === "updatedAt") orderBy = [{ updatedAt: dir }, { id: "asc" }]
  if (query.sort === "roleCount")
    orderBy = [{ roles: { _count: dir } }, { id: "asc" }]
  if (query.sort === "name") orderBy = [{ name: dir }, { id: "asc" }]

  const total = await prisma.feature.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize
  const features = await prisma.feature.findMany({
    where,
    orderBy,
    skip,
    take: query.pageSize,
    include: {
      roles: { include: { role: true }, orderBy: { role: { name: "asc" } } },
      _count: { select: { roles: true } },
    },
  })

  const rows: FeatureManagementRow[] = features.map((feature) => ({
    id: feature.id,
    key: feature.key,
    name: feature.name,
    description: feature.description,
    createdAt: feature.createdAt.toISOString(),
    updatedAt: feature.updatedAt.toISOString(),
    roleCount: feature._count.roles,
    roles: feature.roles.map((item) => ({
      id: item.role.id,
      key: item.role.key,
      name: item.role.name,
      disabled: item.role.disabled,
    })),
  }))

  return result(rows, total, page, query.pageSize)
}
