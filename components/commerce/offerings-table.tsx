import { Suspense } from "react"
import Link from "next/link"
import { PlusIcon } from "lucide-react"

import { OfferingStatusActions } from "@/components/commerce/offering-actions"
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
import type {
  OfferingRow,
  OfferingsQuery,
  PagedResult,
} from "@/lib/commerce/queries"
import type { RawSearchParams } from "@/lib/table-query"

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: "Published",
  DRAFT: "Draft",
  ARCHIVED: "Archived",
}

function OfferingsFilters() {
  const fields: TableFilterField[] = [
    {
      type: "search",
      name: "query",
      label: "Search offerings",
      placeholder: "Title, slug, or summary…",
    },
    {
      type: "select",
      name: "status",
      label: "Status",
      defaultValue: "all",
      options: [
        { label: "All statuses", value: "all" },
        { label: "Published", value: "PUBLISHED" },
        { label: "Draft", value: "DRAFT" },
        { label: "Archived", value: "ARCHIVED" },
      ],
    },
    {
      type: "select",
      name: "type",
      label: "Type",
      defaultValue: "all",
      options: [
        { label: "All types", value: "all" },
        { label: "Product", value: "PRODUCT" },
        { label: "Service", value: "SERVICE" },
        { label: "Bundle", value: "BUNDLE" },
      ],
    },
  ]
  return <TableFilters fields={fields} />
}

export function OfferingsTable({
  query,
  result,
  currentParams,
}: {
  query: OfferingsQuery
  result: PagedResult<OfferingRow>
  currentParams: URLSearchParams | RawSearchParams
}) {
  const columns: ServerTableColumn<OfferingRow>[] = [
    {
      id: "title",
      header: "Offering",
      sortable: true,
      sortKey: "title",
      className: "min-w-64",
      cell: (row) => (
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/admin/offerings/${row.id}/edit`}
            className="truncate font-medium hover:underline"
          >
            {row.title}
          </Link>
          <p className="truncate text-muted-foreground">{row.slug}</p>
        </div>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: (row) => <Badge variant="outline">{row.type}</Badge>,
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <Badge variant={row.status === "PUBLISHED" ? "default" : "outline"}>
          {STATUS_LABEL[row.status] ?? row.status}
        </Badge>
      ),
    },
    {
      id: "price",
      header: "Price",
      sortable: true,
      sortKey: "price",
      cell: (row) => formatMoney(row.price, row.currency),
    },
    {
      id: "processing",
      header: "Processing",
      cell: (row) =>
        row.processingTimeDays > 0 ? `${row.processingTimeDays}d` : "—",
    },
    {
      id: "orders",
      header: "Orders",
      cell: (row) => row.orderCount,
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      sortable: true,
      sortKey: "updatedAt",
      className: "min-w-40",
      cell: (row) => (
        <time dateTime={row.updatedAt}>{formatDate(row.updatedAt)}</time>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "end",
      cell: (row) => (
        <OfferingStatusActions
          id={row.id}
          status={row.status}
          orderCount={row.orderCount}
        />
      ),
    },
  ]

  return (
    <ServerDataTable
      title="Offerings"
      description="Products, services, and bundles for this company. Drafts stay private; published offerings appear in your storefront."
      basePath="/admin/offerings"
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
      sortableKeys={["title", "price", "updatedAt"]}
      headerActions={
        <Button
          render={<Link href="/admin/offerings/new" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Offering
        </Button>
      }
      toolbar={
        <Suspense fallback={<TableFiltersSkeleton />}>
          <OfferingsFilters />
        </Suspense>
      }
      emptyTitle="No offerings match"
      emptyDescription="Adjust your filters, or create your first offering."
    />
  )
}
