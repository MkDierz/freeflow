import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"

import { ArrowLeftIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { PostViewTracker } from "@/components/posts/post-view-tracker"
import { ArticleJsonLd } from "@/components/seo/article-json-ld"
import { companyDisplayName, resolveCompanyBlog } from "@/lib/companies/blog"
import { sanitizeRichText } from "@/lib/content"
import { coverGradient, socialCoverUrl } from "@/lib/cover-palette"
import { getPostAuthorName } from "@/lib/posts/author"
import {
  DEFAULT_COMPANY_SLUG,
  getPublishedPostBySlug,
  getPublishedPostSlugs,
} from "@/lib/posts/public"
import { absoluteUrl, getSiteUrl } from "@/lib/site"

type PageProps = { params: Promise<{ slug: string; postSlug: string }> }

function renderedDate(value: Date | null, label: string) {
  if (!value) return null
  const iso = value.toISOString()
  return (
    <p className="text-sm text-muted-foreground">
      {label}{" "}
      <time dateTime={iso}>
        {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(value)}
      </time>
    </p>
  )
}

function canonicalFor(companySlug: string, postSlug: string) {
  return companySlug === DEFAULT_COMPANY_SLUG
    ? `/post/${postSlug}`
    : `/company/${companySlug}/${postSlug}`
}

async function loadPost(slug: string, postSlug: string) {
  const company = await resolveCompanyBlog(slug)
  if (!company) return null
  const post = await getPublishedPostBySlug(postSlug, company.id)
  if (!post) return null
  return { company, post }
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug, postSlug } = await params
  const loaded = await loadPost(slug, postSlug)
  if (!loaded) return {}
  const { company, post } = loaded

  const siteUrl = getSiteUrl()
  const title = post.seoTitle || post.title
  const description = post.seoDescription || post.excerpt
  const canonical = post.canonicalUrl || canonicalFor(company.slug, post.slug)
  const absoluteCanonical = canonical.startsWith("http")
    ? canonical
    : `${siteUrl}${canonical.startsWith("/") ? "" : "/"}${canonical}`
  const tags = post.tags.map((item) => item.tag.name)
  const authorName = getPostAuthorName(post)
  const images = post.coverImage
    ? [
        {
          url: absoluteUrl(post.coverImage),
          alt: post.coverImageAlt || post.title,
        },
      ]
    : [
        {
          url: socialCoverUrl("post", post.id, post.updatedAt),
          alt: post.title,
        },
      ]
  const isPublic = company.blogVisibility === "PUBLIC"

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: absoluteCanonical },
    robots: {
      index: isPublic && !post.noIndex,
      follow: isPublic && !post.noIndex,
    },
    openGraph: {
      type: "article",
      title,
      description,
      url: absoluteCanonical,
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      tags,
      images,
      authors: [authorName],
      siteName: companyDisplayName(company),
    },
    twitter: { title, description, images },
  }
}

export async function generateStaticParams() {
  const posts = await getPublishedPostSlugs()
  return posts
    .filter((post) => post.company.slug !== DEFAULT_COMPANY_SLUG)
    .map((post) => ({ slug: post.company.slug, postSlug: post.slug }))
}

export default async function CompanyPostPage({ params }: PageProps) {
  const { slug, postSlug } = await params
  const loaded = await loadPost(slug, postSlug)
  if (!loaded) notFound()
  const { company, post } = loaded

  const siteUrl = getSiteUrl()
  const canonical = post.canonicalUrl || canonicalFor(company.slug, post.slug)
  const absoluteCanonical = canonical.startsWith("http")
    ? canonical
    : `${siteUrl}${canonical.startsWith("/") ? "" : "/"}${canonical}`
  const description = post.seoDescription || post.excerpt
  const authorName = getPostAuthorName(post)
  const tags = post.tags.map((item) => item.tag.name)
  const displayName = companyDisplayName(company)
  const articleImage = post.coverImage
    ? post.coverImage.startsWith("http")
      ? post.coverImage
      : `${siteUrl}${post.coverImage.startsWith("/") ? "" : "/"}${post.coverImage}`
    : undefined

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description,
    image: [articleImage ?? socialCoverUrl("post", post.id, post.updatedAt)],
    datePublished: post.publishedAt?.toISOString(),
    dateModified: post.updatedAt.toISOString(),
    author: { "@type": "Person", name: authorName },
    publisher: { "@type": "Organization", name: displayName },
    keywords: tags.join(", "),
    mainEntityOfPage: absoluteCanonical,
    url: absoluteCanonical,
    articleBody: post.content,
  }

  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 md:py-12 lg:px-6">
      <Link
        href={`/company/${company.slug}`}
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        Back to {displayName}
      </Link>
      <PostViewTracker postId={post.id} />
      <ArticleJsonLd data={jsonLd} />
      <header className="flex flex-col gap-4">
        {post.coverImage ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border">
            <Image
              src={post.coverImage}
              alt={post.coverImageAlt || post.title}
              fill
              loading="eager"
              fetchPriority="high"
              sizes="(min-width: 768px) 768px, 100vw"
              className="object-cover"
            />
          </div>
        ) : (
          <div
            className="relative flex aspect-video w-full items-end overflow-hidden rounded-xl p-6 md:p-10"
            style={{ background: coverGradient(`${post.title}:${post.id}`) }}
          >
            <h1 className="text-2xl font-semibold tracking-tight text-balance text-white md:text-4xl">
              {post.title}
            </h1>
          </div>
        )}
        <div className="flex flex-col gap-3">
          {post.coverImage ? (
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
              {post.title}
            </h1>
          ) : null}
          <p className="text-muted-foreground">{post.excerpt}</p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">
              Written by {authorName}
            </span>
            {renderedDate(post.publishedAt, "Published")}
            {renderedDate(post.updatedAt, "Updated")}
          </div>
          {post.tags.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {post.tags.map((item) => (
                <Badge
                  key={item.tag.id}
                  variant="outline"
                  render={
                    <Link
                      href={`/company/${company.slug}?tag=${item.tag.slug}`}
                    />
                  }
                >
                  {item.tag.name}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      </header>
      <div
        className="prose max-w-none"
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(post.content) }}
      />
    </article>
  )
}
