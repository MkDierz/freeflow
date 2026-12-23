import { Suspense } from "react"
import Link from "next/link"
import { EllipsisIcon, PencilIcon, PlusIcon, SendIcon } from "lucide-react"

import { DeletePostButton } from "@/components/posts/delete-post-button"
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type {
  BlogAuthorOption,
  BlogPostRow,
  BlogPostsQuery,
  PagedResult,
  TagOption,
} from "@/lib/posts/admin"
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

function BlogPostActions({ post }: { post: BlogPostRow }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-8" />}
      >
        <EllipsisIcon aria-hidden="true" />
        <span className="sr-only">Open actions for {post.title}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          {post.published ? (
            <DropdownMenuItem
              render={
                <Link
                  href={
                    post.companySlug === "freeflow"
                      ? `/post/${post.slug}`
                      : `/company/${post.companySlug}/${post.slug}`
                  }
                />
              }
            >
              <SendIcon aria-hidden="true" />
              View Live
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled>
              <SendIcon aria-hidden="true" />
              View Live
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            render={<Link href={`/admin/posts/${post.id}/edit`} />}
          >
            <PencilIcon aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DeletePostButton id={post.id} title={post.title} />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function tagHref(slug: string) {
  return buildTableHref(
    "/admin/posts",
    new URLSearchParams(),
    { tag: slug, page: 1 },
    { resetPage: false }
  )
}

function BlogPostsFilters({
  tagOptions,
  authorOptions = [],
}: {
  tagOptions: TagOption[]
  authorOptions?: BlogAuthorOption[]
}) {
  const fields: TableFilterField[] = [
    {
      type: "search",
      name: "query",
      label: "Search posts",
      placeholder: "Title, slug, or tag…",
    },
    {
      type: "select",
      name: "status",
      label: "Status",
      defaultValue: "all",
      options: [
        { label: "All statuses", value: "all" },
        { label: "Published", value: "published" },
        { label: "Draft", value: "draft" },
      ],
    },
    {
      type: "multiselect",
      name: "tag",
      label: "Tag",
      options: tagOptions.map((item) => ({
        label: item.name,
        value: item.slug,
      })),
    },
  ]

  // Owner filter is admin-only: writers are already scoped to their own
  // posts server-side, so an owner picker would be noise for them.
  if (authorOptions.length) {
    fields.push({
      type: "select",
      name: "authorId",
      label: "Owner",
      defaultValue: "all",
      options: [
        { label: "All owners", value: "all" },
        ...authorOptions.map((item) => ({
          label: item.label,
          value: item.id,
        })),
      ],
    })
  }

  return <TableFilters fields={fields} />
}

export function BlogPostsTable({
  query,
  result,
  currentParams,
  tagOptions,
  authorOptions = [],
}: {
  query: BlogPostsQuery
  result: PagedResult<BlogPostRow>
  currentParams: URLSearchParams | RawSearchParams
  tagOptions: TagOption[]
  authorOptions?: BlogAuthorOption[]
}) {
  const columns: ServerTableColumn<BlogPostRow>[] = [
    {
      id: "titleSlug",
      header: "Title & Slug",
      sortable: true,
      sortKey: "title",
      className: "min-w-72",
      cell: (post: BlogPostRow) => (
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/admin/posts/${post.id}/edit`}
            className="truncate font-medium hover:underline"
          >
            {post.title}
          </Link>
          <p className="truncate text-muted-foreground">{post.slug}</p>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      sortKey: "status",
      cell: (post: BlogPostRow) => (
        <Badge variant={post.published ? "default" : "outline"}>
          {post.published ? "Published" : "Draft"}
        </Badge>
      ),
    },
    {
      id: "author",
      header: "Author",
      className: "min-w-40",
      cell: (post: BlogPostRow) => (
        <span className="truncate">{post.authorName}</span>
      ),
    },
    {
      id: "tags",
      header: "Tags",
      className: "min-w-48",
      cell: (post: BlogPostRow) => {
        if (!post.tags.length) return "—"
        const visibleTags = post.tags.slice(0, 3)
        const remainingCount = post.tags.length - visibleTags.length
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleTags.map((tag) => (
              <Badge
                key={tag.slug}
                variant="outline"
                render={<Link href={tagHref(tag.slug)} scroll={false} />}
              >
                {tag.name}
              </Badge>
            ))}
            {remainingCount > 0 ? (
              <Badge variant="secondary">+{remainingCount}</Badge>
            ) : null}
          </div>
        )
      },
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      sortable: true,
      sortKey: "updatedAt",
      className: "min-w-40",
      cell: (post: BlogPostRow) => (
        <time dateTime={post.updatedAt}>{formatDate(post.updatedAt)}</time>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      srOnlyHeader: true,
      align: "end",
      cell: (post: BlogPostRow) => <BlogPostActions post={post} />,
    },
  ]

  return (
    <ServerDataTable
      title="Posts"
      description="Manage drafts and published posts. Filters, sorting, and pagination are applied on the server."
      basePath="/admin/posts"
      currentParams={currentParams}
      columns={columns}
      result={result}
      state={{
        page: result.page,
        pageSize: result.pageSize,
        sort: query.sort,
        dir: query.dir,
      }}
      getRowId={(post) => post.id}
      sortableKeys={["title", "slug", "status", "updatedAt"]}
      pageSizeOptions={[10, 20, 50, 100]}
      headerActions={
        <Button render={<Link href="/admin/posts/new" />} nativeButton={false}>
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Post
        </Button>
      }
      toolbar={
        <Suspense fallback={<TableFiltersSkeleton />}>
          <BlogPostsFilters
            tagOptions={tagOptions}
            authorOptions={authorOptions}
          />
        </Suspense>
      }
      emptyTitle="No posts match"
      emptyDescription="Adjust your query, status, tag, or owner filters, or check back later."
    />
  )
}
