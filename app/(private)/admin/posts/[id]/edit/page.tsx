import Link from "next/link"
import { notFound } from "next/navigation"
import { ExternalLinkIcon } from "lucide-react"

import {
  PostForm,
  type PostFormInitialValue,
} from "@/components/posts/post-form"
import { SiteHeader } from "@/components/shared/site-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ViewsChart } from "@/components/shared/views-chart"
import { getPostDailyViews, parseAnalyticsRange } from "@/lib/analytics/views"
import { requireWriterFeature } from "@/lib/auth/session"
import { getPostAuthorName } from "@/lib/posts/author"
import { getPostForEdit } from "@/lib/posts/mutations"
import type { RawSearchParams } from "@/lib/table-query"

export default async function EditPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<RawSearchParams>
}) {
  await requireWriterFeature("posts")
  const { id } = await params
  const post = await getPostForEdit(id)
  if (!post) notFound()

  const query = await searchParams
  const dailyViews = await getPostDailyViews(
    post.id,
    parseAnalyticsRange(query.range)
  )

  const views = post.stat?.views ?? 0
  const initialValue: PostFormInitialValue = {
    id: post.id,
    title: post.title,
    slug: post.slug,
    content: post.content,
    excerpt: post.excerpt,
    tags: post.tags.map((item) => ({
      name: item.tag.name,
      slug: item.tag.slug,
    })),
    published: post.published,
    noIndex: post.noIndex,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
    coverImage: post.coverImage,
    coverImageAlt: post.coverImageAlt,
    canonicalUrl: post.canonicalUrl,
    authorDisplayName: post.author ? getPostAuthorName(post) : null,
  }

  return (
    <>
      <SiteHeader title="Edit Post" backHref="/admin/posts">
        <Badge variant="secondary" className="h-7">
          {views} {views === 1 ? "view" : "views"}
        </Badge>
        {post.published ? (
          <Button
            render={
              <Link
                href={
                  post.company.slug === "freeflow"
                    ? `/post/${post.slug}`
                    : `/company/${post.company.slug}/${post.slug}`
                }
                target="_blank"
                rel="noreferrer"
              />
            }
            nativeButton={false}
            variant="outline"
            size="sm"
          >
            <ExternalLinkIcon aria-hidden="true" data-icon="inline-start" />
            View public
          </Button>
        ) : null}
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <PostForm mode="edit" id={post.id} initialValue={initialValue} />
          <ViewsChart
            title="Post views"
            data={dailyViews}
            basePath={`/admin/posts/${post.id}/edit`}
          />
        </div>
      </div>
    </>
  )
}
