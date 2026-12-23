import { Suspense } from "react"
import Link from "next/link"

import { DeleteRoleButton } from "@/components/admin/delete-role-button"
import { RoleDisabledToggle } from "@/components/admin/role-disabled-toggle"
import {
  ServerDataTable,
  type ServerTableColumn,
} from "@/components/shared/server-data-table"
import {
  TableFilters,
  TableFiltersSkeleton,
  type TableFilterField,
} from "@/components/shared/table-query-controls"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SiteHeader } from "@/components/shared/site-header"
import { requireFeature } from "@/lib/auth/session"
import {
  getRoles,
  type RoleManagementQuery,
  type RoleManagementRow,
  type RoleManagementSort,
} from "@/lib/access/roles"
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
  "status",
  "featureCount",
  "userCount",
] as const satisfies readonly RoleManagementSort[]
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

export default async function AdminRolesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireFeature("roles")
  const raw = await searchParams
  const query: RoleManagementQuery = {
    query: readString(raw, "query", "", 120),
    status: readEnum(
      raw,
      "status",
      ["all", "active", "disabled"] as const,
      "all"
    ),
    sort: readEnum(raw, "sort", SORT_KEYS, "name"),
    dir: readSortDirection(raw, "dir", "asc"),
    page: readPositiveInteger(raw, "page", 1),
    pageSize: readPageSize(raw, "pageSize", 10, PAGE_SIZES),
  }
  const result = await getRoles(query, session.companyId)
  const currentParams = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue
    if (Array.isArray(value))
      value.forEach((item) => currentParams.append(key, item))
    else currentParams.append(key, value)
  }

  const filters = [
    {
      type: "search",
      name: "query",
      label: "Search roles",
      placeholder: "Name, key, description…",
    },
    {
      type: "select",
      name: "status",
      label: "Status",
      defaultValue: "all",
      options: [
        { label: "All statuses", value: "all" },
        { label: "Active", value: "active" },
        { label: "Disabled", value: "disabled" },
      ],
    },
  ] as const satisfies readonly TableFilterField[]

  const columns: ServerTableColumn<RoleManagementRow>[] = [
    {
      id: "name",
      header: "Name & Key",
      sortable: true,
      sortKey: "name",
      className: "min-w-56",
      cell: (role) => (
        <div className="flex flex-col gap-1">
          <Link
            href={`/admin/roles/${role.id}/edit`}
            className="truncate font-medium hover:underline"
          >
            {role.name}
          </Link>
          <span className="truncate text-muted-foreground">{role.key}</span>
        </div>
      ),
    },
    {
      id: "key",
      header: "Key",
      sortable: true,
      sortKey: "key",
      cell: (role) => role.key,
    },
    {
      id: "description",
      header: "Description",
      cell: (role) => role.description || "—",
    },
    {
      id: "features",
      header: "Features",
      sortable: true,
      sortKey: "featureCount",
      className: "min-w-48",
      cell: (role) =>
        role.features.length ? (
          <div className="flex flex-wrap gap-1">
            {role.features.map((feature) => (
              <Badge key={feature.id} variant="outline">
                {feature.name}
              </Badge>
            ))}
          </div>
        ) : (
          "No features"
        ),
    },
    {
      id: "userCount",
      header: "Users",
      sortable: true,
      sortKey: "userCount",
      cell: (role) => role.userCount,
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      sortKey: "status",
      cell: (role) => (
        <Badge variant={role.disabled ? "outline" : "default"}>
          {role.disabled ? "Disabled" : "Active"}
        </Badge>
      ),
    },
    {
      id: "createdAt",
      header: "Created",
      sortable: true,
      sortKey: "createdAt",
      cell: (role) => (
        <time dateTime={role.createdAt}>{formatDate(role.createdAt)}</time>
      ),
    },
    {
      id: "updatedAt",
      header: "Updated",
      sortable: true,
      sortKey: "updatedAt",
      cell: (role) => (
        <time dateTime={role.updatedAt}>{formatDate(role.updatedAt)}</time>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      srOnlyHeader: true,
      align: "end",
      cell: (role) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            render={<Link href={`/admin/roles/${role.id}/edit`} />}
            nativeButton={false}
            variant="outline"
            size="sm"
          >
            Edit
          </Button>
          <RoleDisabledToggle
            id={role.id}
            name={role.name}
            disabled={role.disabled}
          />
          <DeleteRoleButton
            id={role.id}
            name={role.name}
            userCount={role.userCount}
          />
        </div>
      ),
    },
  ]

  return (
    <>
      <SiteHeader title="Role Management" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <ServerDataTable
            title="Roles"
            description="Add roles, map seeded features, disable roles, + remove unused roles."
            headerActions={
              <Button
                render={<Link href="/admin/roles/new" />}
                nativeButton={false}
              >
                Add Role
              </Button>
            }
            basePath="/admin/roles"
            currentParams={currentParams}
            columns={columns}
            result={result}
            state={{
              page: result.page,
              pageSize: result.pageSize,
              sort: query.sort,
              dir: query.dir,
            }}
            getRowId={(role) => role.id}
            sortableKeys={SORT_KEYS}
            pageSizeOptions={PAGE_SIZES}
            toolbar={
              <Suspense fallback={<TableFiltersSkeleton />}>
                <TableFilters fields={filters} />
              </Suspense>
            }
            emptyTitle="No roles match"
            emptyDescription="Adjust query or status filters."
          />
        </div>
      </div>
    </>
  )
}
