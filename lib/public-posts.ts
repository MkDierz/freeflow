import type { Prisma } from "@prisma/client"

import { slugify } from "@/lib/content"
import { prisma } from "@/lib/db"
import { getPostAuthorName } from "@/lib/post-author"
import {
  readPositiveInteger,
  readString,
  type RawSearchParams,
} from "@/lib/table-query"

const PUBLIC_POSTS_PAGE_SIZE = 9

export type PublicPostTag = { name: string; slug: string }

export type PublicPostCardData = {
  id: string
  title: string
  slug: string
  excerpt: string
  coverImage: string | null
  coverImageAlt: string | null
  publishedAt: string | null
  updatedAt: string
  authorName: string
  tags: PublicPostTag[]
}

export type PublicPostsQuery = {
  query: string
  tags: string[]
  page: number
}

export type PublicPostsResult = {
  rows: PublicPostCardData[]
  total: number
  page: number
  pageSize: number
  pageCount: number
}

const publicPostInclude = {
  tags: {
    include: { tag: { select: { name: true, slug: true } } },
    orderBy: { tag: { name: "asc" as const } },
  },
  author: { select: { publicName: true, name: true } },
} satisfies Prisma.PostInclude

function toCardData(
  post: Prisma.PostGetPayload<{ include: typeof publicPostInclude }>
): PublicPostCardData {
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverImage: post.coverImage,
    coverImageAlt: post.coverImageAlt,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    updatedAt: post.updatedAt.toISOString(),
    authorName: getPostAuthorName(post),
    tags: post.tags.map((item) => ({
      name: item.tag.name,
      slug: item.tag.slug,
    })),
  }
}

function allParamValues(
  params: RawSearchParams | URLSearchParams,
  key: string
): string[] {
  if (params instanceof URLSearchParams) return params.getAll(key)
  const value = params[key]
  if (Array.isArray(value)) return value
  return value ? [value] : []
}

export function parsePublicPostsQuery(
  params: RawSearchParams | URLSearchParams
): PublicPostsQuery {
  const rawTags = [
    ...allParamValues(params, "tag"),
    // Tolerate comma-separated ?tags=a,b links as well.
    ...allParamValues(params, "tags"),
  ]
  const seen = new Set<string>()
  const tags: string[] = []
  for (const raw of rawTags) {
    for (const part of raw.split(",")) {
      const slug = slugify(part)
      if (!slug || seen.has(slug)) continue
      seen.add(slug)
      tags.push(slug)
    }
  }
  return {
    query: readString(params, "query", "", 120),
    tags,
    page: readPositiveInteger(params, "page", 1),
  }
}

function publicListWhere(query: PublicPostsQuery): Prisma.PostWhereInput {
  // Public lists only surface indexable published posts. Direct slug
  // visits to noIndex posts still work (and stay noindex).
  const where: Prisma.PostWhereInput = { published: true, noIndex: false }

  if (query.tags.length) {
    // AND semantics: a post must carry every selected tag.
    where.AND = query.tags.map((slug) => ({
      tags: { some: { tag: { slug } } },
    }))
  }

  const search = query.query.trim()
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
      { excerpt: { contains: search, mode: "insensitive" } },
      {
        author: {
          is: {
            OR: [
              { publicName: { contains: search, mode: "insensitive" } },
              { name: { contains: search, mode: "insensitive" } },
            ],
          },
        },
      },
      {
        tags: {
          some: { tag: { name: { contains: search, mode: "insensitive" } } },
        },
      },
      {
        tags: {
          some: { tag: { slug: { contains: search, mode: "insensitive" } } },
        },
      },
    ]
  }
  return where
}

export async function getPublishedPosts(
  query: PublicPostsQuery,
  pageSize: number = PUBLIC_POSTS_PAGE_SIZE
): Promise<PublicPostsResult> {
  const where = publicListWhere(query)
  const total = await prisma.post.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * pageSize

  const posts = await prisma.post.findMany({
    where,
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }, { id: "asc" }],
    skip,
    take: pageSize,
    include: publicPostInclude,
  })

  return { rows: posts.map(toCardData), total, page, pageSize, pageCount }
}

export async function getPublishedTagOptions(): Promise<PublicPostTag[]> {
  return prisma.tag.findMany({
    where: {
      posts: { some: { post: { published: true, noIndex: false } } },
    },
    orderBy: { name: "asc" },
    select: { name: true, slug: true },
  })
}

export async function getPublishedPostBySlug(slug: string) {
  return prisma.post.findFirst({
    where: { slug, published: true },
    include: {
      tags: { include: { tag: true }, orderBy: { tag: { name: "asc" } } },
      author: { select: { publicName: true, name: true } },
    },
  })
}

export async function getPublishedPostSlugs() {
  return prisma.post.findMany({
    where: { published: true },
    select: { slug: true },
  })
}

export async function getPublishedPostsForSitemap() {
  return prisma.post.findMany({
    where: { published: true, noIndex: false },
    orderBy: { updatedAt: "desc" },
    select: { slug: true, updatedAt: true },
  })
}
