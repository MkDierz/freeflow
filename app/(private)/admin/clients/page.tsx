import Link from "next/link"
import { Suspense } from "react"

import {
  ServerDataTable,
  type ServerTableColumn,
} from "@/components/shared/server-data-table"
import { SiteHeader } from "@/components/shared/site-header"
import {
  TableFilters,
  TableFiltersSkeleton,
  type TableFilterField,
} from "@/components/shared/table-query-controls"
import { Badge } from "@/components/ui/badge"
import { requireCommerceFeature } from "@/lib/auth/session"
import { getClients, type ClientRow } from "@/lib/commerce/queries"
import {
  readPageSize,
  readPositiveInteger,
  readString,
  toURLSearchParams,
  type RawSearchParams,
} from "@/lib/table-query"

function formatDate(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

export default async function AdminClientsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireCommerceFeature("orders")
  const rawSearchParams = await searchParams
  const query = readString(rawSearchParams, "query", "", 120)
  const page = readPositiveInteger(rawSearchParams, "page", 1)
  const pageSize = readPageSize(
    rawSearchParams,
    "pageSize",
    10,
    [10, 20, 50, 100]
  )
  const result = await getClients(query, session.companyId, page, pageSize)

  const fields: TableFilterField[] = [
    {
      type: "search",
      name: "query",
      label: "Search clients",
      placeholder: "Name, email, or phone…",
    },
  ]

  const columns: ServerTableColumn<ClientRow>[] = [
    {
      id: "name",
      header: "Client",
      sortable: true,
      sortKey: "name",
      className: "min-w-56",
      cell: (row) => (
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate font-medium">{row.displayName}</span>
          <p className="truncate text-muted-foreground">
            {row.email ?? row.phone ?? "—"}
          </p>
        </div>
      ),
    },
    {
      id: "account",
      header: "Account",
      cell: (row) => (
        <Badge variant={row.hasAccount ? "default" : "outline"}>
          {row.hasAccount ? "Freeflow account" : "Walk-in"}
        </Badge>
      ),
    },
    {
      id: "orders",
      header: "Orders",
      cell: (row) => (
        <Link href="/admin/orders" className="hover:underline">
          {row.orderCount}
        </Link>
      ),
    },
    {
      id: "lastOrder",
      header: "Last order",
      cell: (row) => formatDate(row.lastOrderAt),
    },
  ]

  return (
    <>
      <SiteHeader title="Clients" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <ServerDataTable
              title="Clients"
              description="Everyone this company has sold to — account holders and walk-in clients."
              basePath="/admin/clients"
              currentParams={toURLSearchParams(rawSearchParams)}
              columns={columns}
              result={result}
              state={{
                page: result.page,
                pageSize: result.pageSize,
                sort: "name",
                dir: "asc",
              }}
              getRowId={(row) => row.id}
              toolbar={
                <Suspense fallback={<TableFiltersSkeleton />}>
                  <TableFilters fields={fields} />
                </Suspense>
              }
              emptyTitle="No clients yet"
              emptyDescription="Clients appear here after their first booking or logged sale."
            />
          </div>
        </div>
      </div>
    </>
  )
}
