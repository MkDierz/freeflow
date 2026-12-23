import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { PublicPostCard } from "@/components/public/public-post-card"
import { PublicPostFilters } from "@/components/public/public-post-filters"
import { Button } from "@/components/ui/button"
import {
  getPublishedPosts,
  getPublishedTagOptions,
  parsePublicPostsQuery,
} from "@/lib/posts/public"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export const metadata: Metadata = {
  title: "Posts",
  description: "Browse articles from Freeflow.",
  alternates: { canonical: "/posts" },
}

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const rawSearchParams = await searchParams
  const query = parsePublicPostsQuery(rawSearchParams)
  const [result, tagOptions] = await Promise.all([
    getPublishedPosts(query),
    getPublishedTagOptions(),
  ])

  function hrefForPage(page: number) {
    const params = toURLSearchParams(rawSearchParams)
    params.set("page", String(page))
    return `/posts?${params.toString()}`
  }

  const hasFilters = Boolean(query.query.trim()) || query.tags.length > 0
  const hasPrevious = result.page > 1
  const hasNext = result.page < result.pageCount

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 md:py-12 lg:px-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          Posts
        </h1>
        <p className="text-muted-foreground">
          {result.total} {result.total === 1 ? "post" : "posts"}
        </p>
      </div>

      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="flex h-9 items-center justify-between gap-2"
          >
            <div className="h-9 w-24 rounded-md bg-muted/50" />
            <div className="h-9 w-44 rounded-md bg-muted/50 sm:w-64" />
          </div>
        }
      >
        <PublicPostFilters tagOptions={tagOptions} />
      </Suspense>

      {result.rows.length ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {result.rows.map((post) => (
            <PublicPostCard key={post.id} post={post} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
          <p className="font-medium">No posts match</p>
          <p className="text-sm text-muted-foreground">
            Try a different search, or clear the filters to browse everything.
          </p>
          {hasFilters ? (
            <Button
              size="sm"
              variant="outline"
              render={<Link href="/posts" />}
              nativeButton={false}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      )}

      {result.total > 0 ? (
        <nav
          aria-label="Posts pagination"
          className="flex items-center justify-center gap-4"
        >
          {hasPrevious ? (
            <Button
              variant="outline"
              size="sm"
              render={<Link href={hrefForPage(result.page - 1)} />}
              nativeButton={false}
            >
              <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
              Previous
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled>
              <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
              Previous
            </Button>
          )}
          <span className="text-sm text-muted-foreground">
            Page {result.page} of {result.pageCount}
          </span>
          {hasNext ? (
            <Button
              variant="outline"
              size="sm"
              render={<Link href={hrefForPage(result.page + 1)} />}
              nativeButton={false}
            >
              Next
              <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled>
              Next
              <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
            </Button>
          )}
        </nav>
      ) : null}
    </div>
  )
}
