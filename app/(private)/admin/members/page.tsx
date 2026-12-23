import { Suspense } from "react"

import {
  ServerDataTable,
  type ServerTableColumn,
} from "@/components/shared/server-data-table"
import {
  TableFilters,
  TableFiltersSkeleton,
  type TableFilterField,
} from "@/components/shared/table-query-controls"
import { AddMemberForm } from "@/components/admin/add-member-form"
import { UserDisabledToggle } from "@/components/admin/user-disabled-toggle"
import { UserRolesEditor } from "@/components/admin/user-roles-editor"
import { Badge } from "@/components/ui/badge"
import { SiteHeader } from "@/components/shared/site-header"
import { requireFeature } from "@/lib/auth/session"
import type { RawSearchParams } from "@/lib/table-query"
import {
  readEnum,
  readPageSize,
  readPositiveInteger,
  readSortDirection,
  readString,
} from "@/lib/table-query"
import {
  getRoleOptions,
  getUsers,
  type UserManagementQuery,
  type UserManagementRow,
  type UserManagementSort,
} from "@/lib/access/users"

const SORT_KEYS = [
  "name",
  "email",
  "createdAt",
  "updatedAt",
  "status",
] as const satisfies readonly UserManagementSort[]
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

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireFeature("users")
  const raw = await searchParams
  const query: UserManagementQuery = {
    query: readString(raw, "query", "", 120),
    status: readEnum(
      raw,
      "status",
      ["all", "active", "disabled"] as const,
      "all"
    ),
    role: readString(raw, "role", "all", 120) || "all",
    sort: readEnum(raw, "sort", SORT_KEYS, "createdAt"),
    dir: readSortDirection(raw, "dir", "desc"),
    page: readPositiveInteger(raw, "page", 1),
    pageSize: readPageSize(raw, "pageSize", 10, PAGE_SIZES),
  }
  const [result, roleOptions] = await Promise.all([
    getUsers(query, session.companyId),
    getRoleOptions(session.companyId),
  ])
  const currentParams = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue
    if (Array.isArray(value))
      value.forEach((item) => currentParams.append(key, item))
    else currentParams.append(key, value)
  }

  const filterFields = [
    {
      type: "search",
      name: "query",
      label: "Search users",
      placeholder: "Name or email…",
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
    {
      type: "select",
      name: "role",
      label: "Role",
      defaultValue: "all",
      options: [
        { label: "All roles", value: "all" },
        ...roleOptions.map((role) => ({ label: role.name, value: role.key })),
      ],
    },
  ] as const satisfies readonly TableFilterField[]

  const columns: ServerTableColumn<UserManagementRow>[] = [
    {
      id: "name",
      header: "Name & Email",
      sortable: true,
      sortKey: "name",
      className: "min-w-56",
      cell: (user) => (
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-medium">
              {user.name || "Unnamed"}
            </span>
            <span className="truncate text-muted-foreground">{user.email}</span>
          </div>
        </div>
      ),
    },
    {
      id: "roles",
      header: "Roles",
      className: "min-w-44",
      cell: (user) =>
        user.roles.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {user.roles.map((role) => (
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
      id: "status",
      header: "Status",
      sortable: true,
      sortKey: "status",
      cell: (user) => (
        <Badge variant={user.disabled ? "destructive" : "default"}>
          {user.disabled ? "Disabled" : "Active"}
        </Badge>
      ),
    },
    {
      id: "createdAt",
      header: "Created",
      sortable: true,
      sortKey: "createdAt",
      cell: (user) => (
        <time dateTime={user.createdAt}>{formatDate(user.createdAt)}</time>
      ),
    },
    {
      id: "updatedAt",
      header: "Updated",
      sortable: true,
      sortKey: "updatedAt",
      cell: (user) => (
        <time dateTime={user.updatedAt}>{formatDate(user.updatedAt)}</time>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      srOnlyHeader: true,
      align: "end",
      cell: (user) => (
        <div className="flex items-center justify-end gap-2">
          <UserRolesEditor
            userId={user.id}
            name={user.name}
            email={user.email}
            roleId={user.roles[0]?.id ?? null}
            roleOptions={roleOptions}
            isCurrentUser={user.id === session.user.id}
          />
          <UserDisabledToggle
            id={user.id}
            name={user.name}
            email={user.email}
            disabled={user.disabled}
          />
        </div>
      ),
    },
  ]

  return (
    <>
      <SiteHeader title="Members" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <AddMemberForm roleOptions={roleOptions} />
          <ServerDataTable
            title="Members"
            description="Review company members, their role, + membership access."
            basePath="/admin/members"
            currentParams={currentParams}
            columns={columns}
            result={result}
            state={{
              page: result.page,
              pageSize: result.pageSize,
              sort: query.sort,
              dir: query.dir,
            }}
            getRowId={(user) => user.id}
            sortableKeys={SORT_KEYS}
            pageSizeOptions={PAGE_SIZES}
            toolbar={
              <Suspense fallback={<TableFiltersSkeleton />}>
                <TableFilters fields={filterFields} />
              </Suspense>
            }
            emptyTitle="No users match"
            emptyDescription="Adjust query, status, or role filters."
          />
        </div>
      </div>
    </>
  )
}
