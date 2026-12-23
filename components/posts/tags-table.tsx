import { Suspense } from "react"
import Link from "next/link"
import { EllipsisIcon, EyeIcon, PencilIcon, PlusIcon } from "lucide-react"

import { DeleteTagButton } from "@/components/posts/delete-tag-button"
import {
  ServerDataTable,
  type ServerTableColumn,
} from "@/components/shared/server-data-table"
import {
  TableFilters,
  TableFiltersSkeleton,
  type TableFilterField,
} from "@/components/shared/table-query-controls"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { PagedResult, TagRow, TagsQuery } from "@/lib/posts/admin"
import { buildTableHref, type RawSearchParams } from "@/lib/table-query"

function formatDate(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function viewPostsHref(tagSlug: string) {
  return buildTableHref(
    "/admin/posts",
    new URLSearchParams(),
    { tag: tagSlug, page: 1 },
    { resetPage: false }
  )
}

function TagActions({ tag }: { tag: TagRow }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-8" />}
      >
        <EllipsisIcon aria-hidden="true" />
        <span className="sr-only">Open actions for {tag.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem
            render={<Link href={viewPostsHref(tag.slug)} scroll={false} />}
          >
            <EyeIcon aria-hidden="true" />
            View Posts
          </DropdownMenuItem>
          <DropdownMenuItem
            render={<Link href={`/admin/tags/${tag.id}/edit`} />}
          >
            <PencilIcon aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DeleteTagButton
            id={tag.id}
            name={tag.name}
            postCount={tag.postCount}
            blockedByOtherPosts={tag.blockedByOtherPosts}
          />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function TagsFilters() {
  const fields = [
    {
      type: "search",
      name: "query",
      label: "Search tags",
      placeholder: "Name or slug…",
    },
    {
      type: "select",
      name: "usage",
      label: "Usage",
      defaultValue: "all",
      options: [
        { label: "All tags", value: "all" },
        { label: "Used", value: "used" },
        { label: "Unused", value: "unused" },
      ],
    },
  ] as const satisfies readonly TableFilterField[]

  return <TableFilters fields={fields} />
}

export function TagsTable({
  query,
  result,
  currentParams,
}: {
  query: TagsQuery
  result: PagedResult<TagRow>
  currentParams: URLSearchParams | RawSearchParams
}) {
  const columns: ServerTableColumn<TagRow>[] = [
    {
      id: "nameSlug",
      header: "Name & Slug",
      sortable: true,
      sortKey: "name",
      className: "min-w-56",
      cell: (tag) => (
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/admin/tags/${tag.id}/edit`}
            className="truncate font-medium hover:underline"
          >
            {tag.name}
          </Link>
          <p className="truncate text-muted-foreground">{tag.slug}</p>
        </div>
      ),
    },
    {
      id: "postCount",
      header: "Posts",
      sortable: true,
      sortKey: "postCount",
      cell: (tag) =>
        tag.postCount > 0 ? (
          <Link
            href={viewPostsHref(tag.slug)}
            scroll={false}
            className="underline-offset-4 hover:underline"
          >
            {tag.postCount}
          </Link>
        ) : (
          tag.postCount
        ),
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      sortable: true,
      sortKey: "updatedAt",
      className: "min-w-40",
      cell: (tag) =>
        tag.updatedAt ? (
          <time dateTime={tag.updatedAt}>{formatDate(tag.updatedAt)}</time>
        ) : (
          "—"
        ),
    },
    {
      id: "actions",
      header: "Actions",
      srOnlyHeader: true,
      align: "end",
      cell: (tag) => <TagActions tag={tag} />,
    },
  ]

  return (
    <ServerDataTable
      title="Tags"
      description="Manage tags, inspect usage, and find tagged posts. All filters, sorting, and pagination are applied on the server."
      basePath="/admin/tags"
      currentParams={currentParams}
      columns={columns}
      result={result}
      state={{
        page: result.page,
        pageSize: result.pageSize,
        sort: query.sort,
        dir: query.dir,
      }}
      getRowId={(tag) => tag.id}
      sortableKeys={["name", "slug", "postCount", "updatedAt"]}
      pageSizeOptions={[10, 20, 50, 100]}
      headerActions={
        <Button render={<Link href="/admin/tags/new" />} nativeButton={false}>
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Tag
        </Button>
      }
      toolbar={
        <Suspense fallback={<TableFiltersSkeleton />}>
          <TagsFilters />
        </Suspense>
      }
      emptyTitle="No tags match"
      emptyDescription="Adjust your query or usage filter, or check back later."
    />
  )
}
