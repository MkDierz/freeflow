import { Suspense } from "react"
import Link from "next/link"

import { TaskStatusSelect } from "@/components/commerce/order-actions"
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
import type { PagedResult, TaskRow, TasksQuery } from "@/lib/commerce/queries"
import type { RawSearchParams } from "@/lib/table-query"

function formatDate(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function TasksFilters({ canSeeAll }: { canSeeAll: boolean }) {
  const scopeOptions = canSeeAll
    ? [
        { label: "All tasks", value: "all" },
        { label: "Mine", value: "mine" },
        { label: "Blocked", value: "blocked" },
        { label: "Overdue", value: "overdue" },
        { label: "Unassigned", value: "unassigned" },
      ]
    : [
        { label: "Mine", value: "mine" },
        { label: "Blocked (mine)", value: "blocked" },
        { label: "Overdue (mine)", value: "overdue" },
      ]
  const fields: TableFilterField[] = [
    {
      type: "search",
      name: "query",
      label: "Search tasks",
      placeholder: "Task, offering, or client…",
    },
    {
      type: "select",
      name: "scope",
      label: "Scope",
      defaultValue: "mine",
      options: scopeOptions,
    },
    {
      type: "select",
      name: "status",
      label: "Status",
      defaultValue: "all",
      options: [
        { label: "All statuses", value: "all" },
        { label: "To do", value: "TODO" },
        { label: "In progress", value: "IN_PROGRESS" },
        { label: "Blocked", value: "BLOCKED" },
        { label: "Done", value: "DONE" },
        { label: "Cancelled", value: "CANCELLED" },
      ],
    },
  ]
  return <TableFilters fields={fields} />
}

export function TasksTable({
  result,
  currentParams,
  canSeeAll,
}: {
  query: TasksQuery
  result: PagedResult<TaskRow>
  currentParams: URLSearchParams | RawSearchParams
  canSeeAll: boolean
}) {
  const columns: ServerTableColumn<TaskRow>[] = [
    {
      id: "task",
      header: "Task",
      className: "min-w-72",
      cell: (row) => (
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/admin/orders/${row.orderId}`}
            className="truncate font-medium hover:underline"
          >
            {row.parentTitle ? `${row.parentTitle} › ` : ""}
            {row.title}
          </Link>
          <p className="truncate text-muted-foreground">
            {row.offeringTitle} · {row.clientName}
            {row.stepName ? ` · ${row.stepName}` : ""}
          </p>
        </div>
      ),
    },
    {
      id: "priority",
      header: "Priority",
      cell: (row) => (
        <Badge
          variant={
            row.priority === "URGENT" || row.priority === "HIGH"
              ? "destructive"
              : "outline"
          }
        >
          {row.priority}
        </Badge>
      ),
    },
    {
      id: "assignee",
      header: "Assignee",
      cell: (row) => row.assigneeName ?? "Unassigned",
    },
    {
      id: "due",
      header: "Due",
      className: "min-w-40",
      cell: (row) => (
        <span
          className={row.overdue ? "font-medium text-destructive" : undefined}
        >
          {formatDate(row.dueAt)}
          {row.overdue ? " (overdue)" : ""}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <TaskStatusSelect taskId={row.id} status={row.status} />,
    },
  ]

  return (
    <ServerDataTable
      title="Tasks"
      description="Work across all orders — your queue first, then everything blocked or overdue."
      basePath="/admin/tasks"
      currentParams={currentParams}
      columns={columns}
      result={result}
      state={{
        page: result.page,
        pageSize: result.pageSize,
        sort: "createdAt",
        dir: "desc",
      }}
      getRowId={(row) => row.id}
      toolbar={
        <Suspense fallback={<TableFiltersSkeleton />}>
          <TasksFilters canSeeAll={canSeeAll} />
        </Suspense>
      }
      emptyTitle="No tasks match"
      emptyDescription="Adjust your filters. New tasks appear here as orders progress."
    />
  )
}
