import Image from "next/image"
import Link from "next/link"
import { FileTextIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import type { PublicPostCardData } from "@/lib/public-posts"

function formatDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date)
}

export function PublicPostCard({ post }: { post: PublicPostCardData }) {
  const date = formatDate(post.publishedAt ?? post.updatedAt)
  const postHref =
    post.companySlug === "freeflow"
      ? `/post/${post.slug}`
      : `/company/${post.companySlug}/${post.slug}`
  const tagHref = (slug: string) =>
    post.companySlug === "freeflow"
      ? `/posts?tag=${slug}`
      : `/company/${post.companySlug}?tag=${slug}`

  return (
    <article className="flex min-w-0 flex-col gap-3">
      {post.coverImage ? (
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border">
          <Image
            src={post.coverImage}
            alt={post.coverImageAlt || post.title}
            fill
            sizes="(min-width: 1024px) 384px, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      ) : (
        <div className="flex aspect-video w-full items-center justify-center rounded-xl border bg-muted">
          <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-lg leading-snug font-semibold tracking-tight">
          <Link href={postHref} className="hover:underline">
            {post.title}
          </Link>
        </h3>
        <p className="line-clamp-3 text-sm text-muted-foreground">
          {post.excerpt}
        </p>
        <p className="text-xs text-muted-foreground">
          Written by {post.authorName}
          {" · "}
          <Link
            href={`/company/${post.companySlug}`}
            className="hover:underline"
          >
            {post.companyName}
          </Link>
          {date ? (
            <>
              {" · "}
              <time dateTime={post.publishedAt ?? post.updatedAt}>{date}</time>
            </>
          ) : null}
        </p>
        {post.tags.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {post.tags.map((tag) => (
              <Badge
                key={tag.slug}
                variant="outline"
                render={<Link href={tagHref(tag.slug)} />}
              >
                {tag.name}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  )
}
