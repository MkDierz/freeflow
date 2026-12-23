import { Suspense } from "react"
import Link from "next/link"
import { EllipsisIcon, PencilIcon, PlusIcon } from "lucide-react"

import { DeleteCurrencyButton } from "@/components/finance/admin-delete-buttons"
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
import type {
  CurrenciesQuery,
  FinanceCurrencyAdminRow,
} from "@/lib/finance/queries"
import type { PagedResult } from "@/lib/posts/admin"
import type { RawSearchParams } from "@/lib/table-query"

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value))
}

function CurrencyActions({ currency }: { currency: FinanceCurrencyAdminRow }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-8" />}
      >
        <EllipsisIcon aria-hidden="true" />
        <span className="sr-only">Open actions for {currency.code}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem
            render={
              <Link href={`/admin/finance/currencies/${currency.id}/edit`} />
            }
          >
            <PencilIcon aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DeleteCurrencyButton id={currency.id} code={currency.code} />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CurrencyFilters() {
  const fields = [
    {
      type: "search",
      name: "query",
      label: "Search currencies",
      placeholder: "Code, name or symbol…",
    },
    {
      type: "select",
      name: "status",
      label: "Status",
      defaultValue: "all",
      options: [
        { label: "All currencies", value: "all" },
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
    },
  ] as const satisfies readonly TableFilterField[]

  return <TableFilters fields={fields} />
}

export function CurrenciesTable({
  query,
  result,
  currentParams,
}: {
  query: CurrenciesQuery
  result: PagedResult<FinanceCurrencyAdminRow>
  currentParams: URLSearchParams | RawSearchParams
}) {
  const columns: ServerTableColumn<FinanceCurrencyAdminRow>[] = [
    {
      id: "codeName",
      header: "Code & Name",
      sortable: true,
      sortKey: "code",
      className: "min-w-48",
      cell: (currency) => (
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/admin/finance/currencies/${currency.id}/edit`}
            className="truncate font-medium hover:underline"
          >
            {currency.code}
          </Link>
          <p className="truncate text-muted-foreground">{currency.name}</p>
        </div>
      ),
    },
    {
      id: "symbol",
      header: "Symbol",
      cell: (currency) => currency.symbol,
    },
    {
      id: "decimalPlaces",
      header: "Decimal places",
      cell: (currency) => currency.decimalPlaces,
    },
    {
      id: "walletCount",
      header: "Wallets",
      cell: (currency) => currency.walletCount,
    },
    {
      id: "status",
      header: "Status",
      cell: (currency) => (
        <div className="flex flex-wrap gap-1">
          {currency.isDefault ? <Badge>Default</Badge> : null}
          <Badge variant={currency.isActive ? "secondary" : "outline"}>
            {currency.isActive ? "Active" : "Inactive"}
          </Badge>
        </div>
      ),
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      sortable: true,
      sortKey: "createdAt",
      className: "min-w-40",
      cell: (currency) => (
        <time dateTime={currency.updatedAt}>
          {formatDate(currency.updatedAt)}
        </time>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      srOnlyHeader: true,
      align: "end",
      cell: (currency) => <CurrencyActions currency={currency} />,
    },
  ]

  return (
    <ServerDataTable
      title="Currencies"
      description="Currencies used by any wallet cannot be deleted — deactivate them instead. Exactly one currency is the default for new users' main wallets."
      basePath="/admin/finance/currencies"
      currentParams={currentParams}
      columns={columns}
      result={result}
      state={{
        page: result.page,
        pageSize: result.pageSize,
        sort: query.sort,
        dir: query.dir,
      }}
      getRowId={(currency) => currency.id}
      sortableKeys={["code", "name", "createdAt"]}
      pageSizeOptions={[10, 20, 50, 100]}
      headerActions={
        <Button
          render={<Link href="/admin/finance/currencies/new" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Currency
        </Button>
      }
      toolbar={
        <Suspense fallback={<TableFiltersSkeleton />}>
          <CurrencyFilters />
        </Suspense>
      }
      emptyTitle="No currencies match"
      emptyDescription="Adjust your query or status filter, or check back later."
    />
  )
}
