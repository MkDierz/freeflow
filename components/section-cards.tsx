import Link from "next/link"

import { Badge } from "@/components/ui/badge"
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
  EmptyTitle,
} from "@/components/ui/empty"
import type { DashboardPost } from "@/lib/analytics/dashboard"

function formatDate(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date)
}

function PostList({
  posts,
  emptyTitle,
  emptyDescription,
}: {
  posts: DashboardPost[]
  emptyTitle: string
  emptyDescription: string
}) {
  if (!posts.length) {
    return (
      <Empty className="min-h-32 border-0 p-4">
        <EmptyHeader>
          <EmptyTitle>{emptyTitle}</EmptyTitle>
          <EmptyDescription>{emptyDescription}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {posts.map((post) => (
        <div key={post.id} className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={
                post.published
                  ? post.companySlug === "freeflow"
                    ? `/post/${post.slug}`
                    : `/company/${post.companySlug}/${post.slug}`
                  : `/admin/posts/${post.id}/edit`
              }
              className="truncate font-medium hover:underline"
            >
              {post.title}
            </Link>
            <p className="truncate text-xs text-muted-foreground">
              {post.published ? "Published" : "Draft"} · updated{" "}
              {formatDate(post.updatedAt)}
            </p>
          </div>
          <Badge variant="secondary">{post.views}</Badge>
        </div>
      ))}
    </div>
  )
}

export async function SectionCards({ companyId }: { companyId: string }) {
  const { getDashboardStats } = await import("@/lib/analytics/dashboard")
  const stats = await getDashboardStats(companyId)

  return (
    <div className="flex flex-col gap-4 px-4 lg:px-6">
      <div className="grid grid-cols-1 gap-4 @xl/main:grid-cols-2 @5xl/main:grid-cols-4">
        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Published Posts</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              {stats.totalPublished}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">{stats.totalDrafts} drafts</Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="text-sm text-muted-foreground">
            {stats.totalPosts} total posts
          </CardFooter>
        </Card>
        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Drafts</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              {stats.totalDrafts}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">Not public</Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="text-sm text-muted-foreground">
            Ready for editorial review
          </CardFooter>
        </Card>
        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Tags</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              {stats.totalTags}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">{stats.unusedTags} unused</Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="text-sm text-muted-foreground">
            Organize posts and reuse topics
          </CardFooter>
        </Card>
        <Card className="@container/card">
          <CardHeader>
            <CardDescription>Total Views</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              {stats.totalViews}
            </CardTitle>
            <CardAction>
              <Badge variant="outline">Simple totals</Badge>
            </CardAction>
          </CardHeader>
          <CardFooter className="text-sm text-muted-foreground">
            Lifetime total · daily uniques in the chart above
          </CardFooter>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recently Updated</CardTitle>
            <CardDescription>Latest real edit timestamps.</CardDescription>
          </CardHeader>
          <CardContent>
            <PostList
              posts={stats.recentlyUpdated}
              emptyTitle="No posts yet"
              emptyDescription="Create your first post."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Top Posts</CardTitle>
            <CardDescription>Published posts by total views.</CardDescription>
          </CardHeader>
          <CardContent>
            <PostList
              posts={stats.topPosts}
              emptyTitle="No published posts"
              emptyDescription="Published posts will appear here."
            />
          </CardContent>
        </Card>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button render={<Link href="/admin/posts/new" />} nativeButton={false}>
          New Post
        </Button>
        <Button
          render={<Link href="/admin/tags/new" />}
          nativeButton={false}
          variant="outline"
        >
          New Tag
        </Button>
        <Button
          render={<Link href="/admin/posts" />}
          nativeButton={false}
          variant="ghost"
        >
          View Posts
        </Button>
      </div>
    </div>
  )
}
