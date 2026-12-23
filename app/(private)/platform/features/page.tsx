import { Suspense } from "react"

import {
  ServerDataTable,
  type ServerTableColumn,
} from "@/components/shared/server-data-table"
import {
  TableFilters,
  TableFiltersSkeleton,
} from "@/components/shared/table-query-controls"
import { Badge } from "@/components/ui/badge"
import { SiteHeader } from "@/components/shared/site-header"
import { requirePlatformAdmin } from "@/lib/auth/session"
import {
  getFeatureManagement,
  type FeatureManagementQuery,
  type FeatureManagementRow,
  type FeatureManagementSort,
} from "@/lib/features"
import type { RawSearchParams } from "@/lib/table-query"
import {
  readEnum,
  readPageSize,
  readPositiveInteger,
  readSortDirection,
  readString,
} from "@/lib/table-query"

const SORT_KEYS = [
  "name",
  "key",
  "createdAt",
  "updatedAt",
  "roleCount",
] as const satisfies readonly FeatureManagementSort[]
const PAGE_SIZES = [10, 20, 50, 100] as const

function formatDate(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

export default async function AdminFeaturesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  await requirePlatformAdmin()
  const raw = await searchParams
  const query: FeatureManagementQuery = {
    query: readString(raw, "query", "", 120),
    sort: readEnum(raw, "sort", SORT_KEYS, "name"),
    dir: readSortDirection(raw, "dir", "asc"),
    page: readPositiveInteger(raw, "page", 1),
    pageSize: readPageSize(raw, "pageSize", 10, PAGE_SIZES),
  }
  const result = await getFeatureManagement(query)
  const currentParams = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue
    if (Array.isArray(value))
      value.forEach((item) => currentParams.append(key, item))
    else currentParams.append(key, value)
  }

  const columns: ServerTableColumn<FeatureManagementRow>[] = [
    {
      id: "name",
      header: "Name",
      sortable: true,
      sortKey: "name",
      cell: (feature) => <span className="font-medium">{feature.name}</span>,
    },
    {
      id: "key",
      header: "Key",
      sortable: true,
      sortKey: "key",
      cell: (feature) => feature.key,
    },
    {
      id: "description",
      header: "Description",
      cell: (feature) => feature.description || "—",
    },
    {
      id: "roles",
      header: "Roles",
      sortable: true,
      sortKey: "roleCount",
      className: "min-w-48",
      cell: (feature) =>
        feature.roles.length ? (
          <div className="flex flex-wrap gap-1">
            {feature.roles.map((role) => (
              <Badge
                key={role.id}
                variant={role.disabled ? "outline" : "secondary"}
              >
                {role.name}
                {role.disabled ? " (disabled)" : ""}
              </Badge>
            ))}
          </div>
        ) : (
          "No roles"
        ),
    },
    {
      id: "createdAt",
      header: "Created",
      sortable: true,
      sortKey: "createdAt",
      cell: (feature) => (
        <time dateTime={feature.createdAt}>
          {formatDate(feature.createdAt)}
        </time>
      ),
    },
    {
      id: "updatedAt",
      header: "Updated",
      sortable: true,
      sortKey: "updatedAt",
      cell: (feature) => (
        <time dateTime={feature.updatedAt}>
          {formatDate(feature.updatedAt)}
        </time>
      ),
    },
  ]

  return (
    <>
      <SiteHeader title="Feature Management" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <ServerDataTable
            title="Features"
            description="Seeded application features are read-only. Map them to roles from Role Management. Features are added only by the seeder."
            basePath="/platform/features"
            currentParams={currentParams}
            columns={columns}
            result={result}
            state={{
              page: result.page,
              pageSize: result.pageSize,
              sort: query.sort,
              dir: query.dir,
            }}
            getRowId={(feature) => feature.id}
            sortableKeys={SORT_KEYS}
            pageSizeOptions={PAGE_SIZES}
            toolbar={
              <Suspense fallback={<TableFiltersSkeleton />}>
                <TableFilters
                  fields={[
                    {
                      type: "search",
                      name: "query",
                      label: "Search features",
                      placeholder: "Name, key, description…",
                    },
                  ]}
                />
              </Suspense>
            }
            emptyTitle="No features match"
            emptyDescription="Adjust your query. Features are created only by the seeder."
          />
        </div>
      </div>
    </>
  )
}
