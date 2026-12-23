import { Suspense, type ReactNode } from "react"
import Link from "next/link"
import { cn } from "cn"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ChevronsUpDownIcon,
  SearchIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  buildPageHref,
  buildSortHref,
  type RawSearchParams,
  type SortDirection,
} from "@/lib/table-query"
import {
  PageSizeSelect,
  PageSizeSkeleton,
} from "@/components/shared/table-query-controls"

export type ServerTableColumn<TRow> = {
  id: string
  header: ReactNode
  cell: (row: TRow) => ReactNode
  sortable?: boolean
  sortKey?: string
  align?: "start" | "center" | "end"
  className?: string
  headClassName?: string
  srOnlyHeader?: boolean
}

type ServerTableState = {
  page: number
  pageSize: number
  sort: string
  dir: SortDirection
}

type ServerTableResult<TRow> = {
  rows: TRow[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  from: number
  to: number
}

export type ServerDataTableProps<TRow> = {
  title: string
  description?: string
  caption?: string
  columns: ServerTableColumn<TRow>[]
  result: ServerTableResult<TRow>
  state: ServerTableState
  currentParams: URLSearchParams | RawSearchParams
  basePath: string
  getRowId: (row: TRow) => string
  sortableKeys?: readonly string[]
  pageSizeOptions?: readonly number[]
  toolbar?: ReactNode
  headerActions?: ReactNode
  emptyTitle?: string
  emptyDescription?: string
  className?: string
}

function alignClass(align: ServerTableColumn<unknown>["align"]) {
  if (align === "center") return "text-center"
  if (align === "end") return "text-right"
  return "text-left"
}

function SortIcon({
  active,
  direction,
}: {
  active: boolean
  direction: SortDirection
}) {
  if (!active)
    return (
      <ChevronsUpDownIcon aria-hidden="true" className="size-3.5 opacity-60" />
    )
  if (direction === "asc")
    return <ArrowUpIcon aria-hidden="true" className="size-3.5" />
  return <ArrowDownIcon aria-hidden="true" className="size-3.5" />
}

type PageNumberItem = number | "ellipsis"

function pageNumbers(page: number, pageCount: number): PageNumberItem[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1)
  if (page <= 4) return [1, 2, 3, 4, "ellipsis", pageCount]
  if (page >= pageCount - 3) {
    return [
      1,
      "ellipsis",
      pageCount - 3,
      pageCount - 2,
      pageCount - 1,
      pageCount,
    ]
  }
  return [1, "ellipsis", page - 1, page, page + 1, "ellipsis", pageCount]
}

function DisabledPaginationButton({
  label,
  children,
  size = "icon",
}: {
  label: string
  children: ReactNode
  size?: "icon" | "default"
}) {
  return (
    <Button variant="ghost" size={size} disabled aria-label={label}>
      {children}
    </Button>
  )
}

function ServerPagination({
  basePath,
  currentParams,
  state,
  pageCount,
  ariaLabel,
}: {
  basePath: string
  currentParams: URLSearchParams | RawSearchParams
  state: ServerTableState
  pageCount: number
  ariaLabel: string
}) {
  const page = state.page
  const safePageCount = Math.max(1, pageCount)
  const previousHref = buildPageHref(basePath, currentParams, page - 1)
  const nextHref = buildPageHref(basePath, currentParams, page + 1)
  const firstHref = buildPageHref(basePath, currentParams, 1)
  const lastHref = buildPageHref(basePath, currentParams, safePageCount)

  return (
    <Pagination className="mx-0 w-auto justify-start" aria-label={ariaLabel}>
      <PaginationContent>
        <PaginationItem>
          {page > 1 ? (
            <PaginationLink
              href={firstHref}
              scroll={false}
              aria-label="Go to first page"
              size="icon"
            >
              <ChevronsLeftIcon aria-hidden="true" />
            </PaginationLink>
          ) : (
            <DisabledPaginationButton label="Go to first page">
              <ChevronsLeftIcon aria-hidden="true" />
            </DisabledPaginationButton>
          )}
        </PaginationItem>
        <PaginationItem>
          {page > 1 ? (
            <PaginationPrevious
              href={previousHref}
              scroll={false}
              aria-label="Go to previous page"
            />
          ) : (
            <DisabledPaginationButton
              label="Go to previous page"
              size="default"
            >
              <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
              <span className="hidden sm:block">Previous</span>
            </DisabledPaginationButton>
          )}
        </PaginationItem>
        {pageNumbers(page, safePageCount).map((item, index) => (
          <PaginationItem
            key={item === "ellipsis" ? `ellipsis-${index}` : item}
          >
            {item === "ellipsis" ? (
              <PaginationEllipsis />
            ) : (
              <PaginationLink
                href={buildPageHref(basePath, currentParams, item)}
                scroll={false}
                isActive={item === page}
                aria-label={`Go to page ${item}`}
                size="icon"
              >
                {item}
              </PaginationLink>
            )}
          </PaginationItem>
        ))}
        <PaginationItem>
          {page < safePageCount ? (
            <PaginationNext
              href={nextHref}
              scroll={false}
              aria-label="Go to next page"
            />
          ) : (
            <DisabledPaginationButton label="Go to next page" size="default">
              <span className="hidden sm:block">Next</span>
              <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
            </DisabledPaginationButton>
          )}
        </PaginationItem>
        <PaginationItem>
          {page < safePageCount ? (
            <PaginationLink
              href={lastHref}
              scroll={false}
              aria-label="Go to last page"
              size="icon"
            >
              <ChevronsRightIcon aria-hidden="true" />
            </PaginationLink>
          ) : (
            <DisabledPaginationButton label="Go to last page">
              <ChevronsRightIcon aria-hidden="true" />
            </DisabledPaginationButton>
          )}
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}

export function ServerDataTable<TRow>({
  title,
  description,
  caption,
  columns,
  result,
  state,
  currentParams,
  basePath,
  getRowId,
  sortableKeys = [],
  pageSizeOptions = [10, 20, 50, 100],
  toolbar,
  headerActions,
  emptyTitle = "No results",
  emptyDescription = "Try changing your filters or checking back later.",
  className,
}: ServerDataTableProps<TRow>) {
  const visibleColumns = columns
  const sortableKeySet = new Set(sortableKeys)
  const colSpan = Math.max(1, visibleColumns.length)
  const pageCount = Math.max(1, result.pageCount)
  const total = result.total
  const from = result.from
  const to = result.to

  return (
    <Card className={cn("w-full min-w-0", className)}>
      <CardHeader className="border-b">
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
        {headerActions ? <CardAction>{headerActions}</CardAction> : null}
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">
        {toolbar}
        <div className="max-w-full min-w-0 overflow-hidden rounded-lg border">
          <Table>
            {caption ? <TableCaption>{caption}</TableCaption> : null}
            <TableHeader>
              <TableRow>
                {visibleColumns.map((column) => {
                  const sortKey = column.sortKey ?? column.id
                  const sortable = Boolean(
                    column.sortable && sortableKeySet.has(sortKey)
                  )
                  const active = state.sort === sortKey
                  const ariaSort = !sortable
                    ? undefined
                    : active
                      ? state.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  const label =
                    typeof column.header === "string"
                      ? column.header
                      : column.id

                  return (
                    <TableHead
                      key={column.id}
                      scope="col"
                      aria-sort={ariaSort}
                      className={cn(
                        alignClass(column.align),
                        column.headClassName
                      )}
                    >
                      {column.srOnlyHeader ? (
                        <span className="sr-only">{column.header}</span>
                      ) : sortable ? (
                        <Link
                          href={buildSortHref(
                            basePath,
                            currentParams,
                            sortKey,
                            state.sort,
                            state.dir
                          )}
                          scroll={false}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          <span
                            className={cn(column.align === "end" && "ml-auto")}
                          >
                            {label}
                          </span>
                          <SortIcon active={active} direction={state.dir} />
                        </Link>
                      ) : (
                        column.header
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.length ? (
                result.rows.map((row) => (
                  <TableRow key={getRowId(row)}>
                    {visibleColumns.map((column) => (
                      <TableCell
                        key={column.id}
                        className={cn(
                          alignClass(column.align),
                          column.className
                        )}
                      >
                        {column.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={colSpan} className="p-0">
                    <Empty className="min-h-40 border-0 p-6">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <SearchIcon aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle>{emptyTitle}</EmptyTitle>
                        <EmptyDescription>{emptyDescription}</EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      <CardFooter className="flex flex-col gap-4 border-t md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
          <p className="text-sm text-muted-foreground">
            {total === 0
              ? "Showing 0 of 0"
              : `Showing ${from}–${to} of ${total}`}{" "}
            · Page {pageCount ? result.page : 1} of {pageCount}
          </p>
          <Suspense fallback={<PageSizeSkeleton />}>
            <PageSizeSelect
              pageSize={state.pageSize}
              pageSizeOptions={pageSizeOptions}
              basePath={basePath}
              currentParams={currentParams}
            />
          </Suspense>
        </div>
        <ServerPagination
          basePath={basePath}
          currentParams={currentParams}
          state={{ ...state, page: result.page, pageSize: result.pageSize }}
          pageCount={pageCount}
          ariaLabel={`${title} pagination`}
        />
      </CardFooter>
    </Card>
  )
}
