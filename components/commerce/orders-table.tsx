import { Suspense } from "react"
import Link from "next/link"
import { PlusIcon } from "lucide-react"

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
import { formatMoney } from "@/lib/finance/money"
import type { OrderRow, OrdersQuery, PagedResult } from "@/lib/commerce/queries"
import type { RawSearchParams } from "@/lib/table-query"

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function OrdersFilters({ stepOptions }: { stepOptions: string[] }) {
  const fields: TableFilterField[] = [
    {
      type: "search",
      name: "query",
      label: "Search orders",
      placeholder: "Offering, client, or order id…",
    },
    {
      type: "select",
      name: "status",
      label: "Status",
      defaultValue: "all",
      options: [
        { label: "All statuses", value: "all" },
        { label: "Booked", value: "BOOKED" },
        { label: "In progress", value: "IN_PROGRESS" },
        { label: "Completed", value: "COMPLETED" },
        { label: "Cancelled", value: "CANCELLED" },
      ],
    },
    {
      type: "select",
      name: "paymentStatus",
      label: "Payment",
      defaultValue: "all",
      options: [
        { label: "All payments", value: "all" },
        { label: "Unpaid", value: "UNPAID" },
        { label: "Claimed", value: "PAYMENT_CLAIMED" },
        { label: "Paid", value: "PAID" },
        { label: "Refunded", value: "REFUNDED" },
      ],
    },
    {
      type: "select",
      name: "type",
      label: "Offering type",
      defaultValue: "all",
      options: [
        { label: "All types", value: "all" },
        { label: "Product", value: "PRODUCT" },
        { label: "Service", value: "SERVICE" },
        { label: "Bundle", value: "BUNDLE" },
      ],
    },
  ]
  if (stepOptions.length) {
    fields.push({
      type: "select",
      name: "step",
      label: "Current step",
      defaultValue: "",
      options: [
        { label: "Any step", value: "" },
        ...stepOptions.map((s) => ({ label: s, value: s })),
      ],
    })
  }
  return <TableFilters fields={fields} />
}

export function OrdersTable({
  query,
  result,
  currentParams,
  stepOptions,
  canCreate,
}: {
  query: OrdersQuery
  result: PagedResult<OrderRow>
  currentParams: URLSearchParams | RawSearchParams
  stepOptions: string[]
  canCreate: boolean
}) {
  const columns: ServerTableColumn<OrderRow>[] = [
    {
      id: "offering",
      header: "Offering & Client",
      className: "min-w-64",
      cell: (row) => (
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/admin/orders/${row.id}`}
            className="truncate font-medium hover:underline"
          >
            {row.offeringTitle}
          </Link>
          <p className="truncate text-muted-foreground">
            {row.clientName} · {row.offeringType}
          </p>
        </div>
      ),
    },
    {
      id: "total",
      header: "Total",
      sortable: true,
      sortKey: "totalAmount",
      cell: (row) => formatMoney(row.totalAmount, row.currency),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <Badge
          variant={
            row.status === "COMPLETED"
              ? "default"
              : row.status === "CANCELLED"
                ? "destructive"
                : "outline"
          }
        >
          {row.status.replace("_", " ")}
        </Badge>
      ),
    },
    {
      id: "payment",
      header: "Payment",
      cell: (row) => (
        <Badge variant={row.paymentStatus === "PAID" ? "default" : "secondary"}>
          {row.paymentStatus.replace("_", " ")}
        </Badge>
      ),
    },
    {
      id: "step",
      header: "Current step",
      cell: (row) => row.currentStepName ?? "—",
    },
    {
      id: "pm",
      header: "PM",
      cell: (row) => row.projectManagerName ?? "—",
    },
    {
      id: "createdAt",
      header: "Created",
      sortable: true,
      sortKey: "createdAt",
      className: "min-w-40",
      cell: (row) => (
        <time dateTime={row.createdAt}>{formatDate(row.createdAt)}</time>
      ),
    },
  ]

  return (
    <ServerDataTable
      title="Orders"
      description="Sales and bookings for this company, with live workflow and payment status."
      basePath="/admin/orders"
      currentParams={currentParams}
      columns={columns}
      result={result}
      state={{
        page: result.page,
        pageSize: result.pageSize,
        sort: query.sort,
        dir: query.dir,
      }}
      getRowId={(row) => row.id}
      sortableKeys={["createdAt", "totalAmount", "updatedAt"]}
      headerActions={
        canCreate ? (
          <Button
            render={<Link href="/admin/orders/new" />}
            nativeButton={false}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            Log Sale
          </Button>
        ) : null
      }
      toolbar={
        <Suspense fallback={<TableFiltersSkeleton />}>
          <OrdersFilters stepOptions={stepOptions} />
        </Suspense>
      }
      emptyTitle="No orders match"
      emptyDescription="Adjust your filters, or log a sale to create the first order."
    />
  )
}
