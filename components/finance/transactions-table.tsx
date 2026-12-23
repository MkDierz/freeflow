import { Suspense } from "react"
import Link from "next/link"
import { EllipsisIcon, PencilIcon, PlusIcon } from "lucide-react"

import { DateRangeFilter } from "@/components/finance/date-range-filter"
import { DeleteTransactionButton } from "@/components/finance/delete-transaction-button"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatSignedMoney } from "@/lib/finance/money"
import type {
  FinanceTagOption,
  FinanceTransactionRow,
  FinanceTransactionsQuery,
} from "@/lib/finance/queries"
import { formatDateTimeInSiteTimeZone } from "@/lib/finance/time"
import type { PagedResult } from "@/lib/posts/admin"
import { buildTableHref, type RawSearchParams } from "@/lib/table-query"

const TYPE_LABELS: Record<string, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
  ADJUSTMENT: "Adjustment",
}

function TransactionActions({ row }: { row: FinanceTransactionRow }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-8" />}
      >
        <EllipsisIcon aria-hidden="true" />
        <span className="sr-only">Open actions</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem
            render={<Link href={`/finance/transactions/${row.id}/edit`} />}
          >
            <PencilIcon aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DeleteTransactionButton
            id={row.id}
            isTransfer={row.type === "TRANSFER"}
          />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type FilterOptions = {
  wallets: { id: string; label: string }[]
  categories: { id: string; label: string }[]
  tags: FinanceTagOption[]
}

function FinanceFilters({ options }: { options: FilterOptions }) {
  const fields = [
    {
      type: "search",
      name: "query",
      label: "Search notes",
      placeholder: "Search notes…",
    },
    {
      type: "select",
      name: "wallet",
      label: "Wallet",
      defaultValue: "all",
      options: [
        { label: "All wallets", value: "all" },
        ...options.wallets.map((wallet) => ({
          label: wallet.label,
          value: wallet.id,
        })),
      ],
    },
    {
      type: "select",
      name: "type",
      label: "Type",
      defaultValue: "all",
      options: [
        { label: "All types", value: "all" },
        { label: "Income", value: "INCOME" },
        { label: "Expense", value: "EXPENSE" },
        { label: "Transfer", value: "TRANSFER" },
        { label: "Adjustment", value: "ADJUSTMENT" },
      ],
    },
    {
      type: "select",
      name: "category",
      label: "Category",
      defaultValue: "all",
      options: [
        { label: "All categories", value: "all" },
        ...options.categories.map((category) => ({
          label: category.label,
          value: category.id,
        })),
      ],
    },
    {
      type: "multiselect",
      name: "tag",
      label: "Tags",
      options: options.tags.map((tag) => ({
        label: tag.slug,
        value: tag.id,
      })),
    },
    {
      type: "select",
      name: "tagMode",
      label: "Tag match",
      defaultValue: "or",
      options: [
        { label: "Any tag (OR)", value: "or" },
        { label: "All tags (AND)", value: "and" },
      ],
    },
  ] as const satisfies readonly TableFilterField[]

  return (
    <div className="flex flex-col gap-2">
      <TableFilters fields={fields} resetParams={["from", "to"]} />
      <DateRangeFilter />
    </div>
  )
}

export function TransactionsTable({
  query,
  result,
  currentParams,
  options,
}: {
  query: FinanceTransactionsQuery
  result: PagedResult<FinanceTransactionRow>
  currentParams: URLSearchParams | RawSearchParams
  options: FilterOptions
}) {
  const columns: ServerTableColumn<FinanceTransactionRow>[] = [
    {
      id: "occurredAt",
      header: "Date",
      sortable: true,
      sortKey: "occurredAt",
      className: "min-w-36",
      cell: (row) => (
        <time dateTime={row.occurredAt}>
          {formatDateTimeInSiteTimeZone(row.occurredAt)}
        </time>
      ),
    },
    {
      id: "description",
      header: "Description",
      className: "min-w-48",
      cell: (row) => (
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate font-medium">
            {row.note?.trim() ? row.note : (TYPE_LABELS[row.type] ?? row.type)}
          </span>
          <span className="flex items-center gap-2 text-muted-foreground">
            <Badge variant="secondary">
              {TYPE_LABELS[row.type] ?? row.type}
            </Badge>
            {row.note?.trim() ? (
              <span className="truncate">
                {TYPE_LABELS[row.type] ?? row.type}
              </span>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      id: "wallet",
      header: "Wallet",
      className: "min-w-32",
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span>{row.walletName}</span>
          <span className="text-muted-foreground">{row.currency.code}</span>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      className: "min-w-32",
      cell: (row) => (
        <Link
          href={buildTableHref(
            "/finance/transactions",
            new URLSearchParams(),
            { category: row.categoryId, page: 1 },
            { resetPage: false }
          )}
          scroll={false}
          className="hover:underline"
        >
          {row.categoryParentName
            ? `${row.categoryParentName} / ${row.categoryName}`
            : row.categoryName}
        </Link>
      ),
    },
    {
      id: "tags",
      header: "Tags",
      cell: (row) =>
        row.tags.length ? (
          <div className="flex flex-wrap gap-1">
            {row.tags.map((tag) => (
              <Link
                key={tag.id}
                href={buildTableHref(
                  "/finance/transactions",
                  new URLSearchParams(),
                  { tag: tag.id, page: 1 },
                  { resetPage: false }
                )}
                scroll={false}
              >
                <Badge variant="outline">{tag.slug}</Badge>
              </Link>
            ))}
          </div>
        ) : (
          "—"
        ),
    },
    {
      id: "amount",
      header: "Amount",
      align: "end",
      sortable: true,
      sortKey: "amount",
      className: "min-w-32 tabular-nums",
      cell: (row) => (
        <span>
          {formatSignedMoney(
            row.direction === "INFLOW" ? 1 : -1,
            row.amount,
            row.currency
          )}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      srOnlyHeader: true,
      align: "end",
      cell: (row) => <TransactionActions row={row} />,
    },
  ]

  return (
    <ServerDataTable
      title="Transactions"
      description="All filters, sorting, and pagination are applied on the server. Summary totals above follow the same filters and exclude transfers from income/expense."
      basePath="/finance/transactions"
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
      sortableKeys={["occurredAt", "amount", "createdAt"]}
      pageSizeOptions={[10, 20, 50, 100]}
      headerActions={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            render={<Link href="/finance/transactions/new?mode=transfer" />}
            nativeButton={false}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            Transfer
          </Button>
          <Button
            render={<Link href="/finance/transactions/new" />}
            nativeButton={false}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            New Transaction
          </Button>
        </div>
      }
      toolbar={
        <Suspense fallback={<TableFiltersSkeleton />}>
          <FinanceFilters options={options} />
        </Suspense>
      }
      emptyTitle="No transactions match"
      emptyDescription="Adjust your filters, or record your first transaction."
    />
  )
}
