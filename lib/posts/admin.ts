import { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import { getAuthorDisplayName } from "@/lib/posts/author"
import {
  readEnum,
  readMultiParam,
  readPageSize,
  readPositiveInteger,
  readSortDirection,
  readString,
  type RawSearchParams,
  type SortDirection,
} from "@/lib/table-query"

type BlogPostTag = { name: string; slug: string }
export type BlogPostRow = {
  id: string
  title: string
  slug: string
  published: boolean
  authorId: string | null
  authorName: string
  companySlug: string
  tags: BlogPostTag[]
  updatedAt: string
}

export type BlogAuthorOption = { id: string; label: string }

type BlogPostsSort = "title" | "slug" | "status" | "updatedAt"
type BlogPostsStatus = "all" | "published" | "draft"
export type BlogPostsQuery = {
  query: string
  status: BlogPostsStatus
  tags: string[]
  authorId: string
  sort: BlogPostsSort
  dir: SortDirection
  page: number
  pageSize: number
}

type TagsSort = "name" | "slug" | "postCount" | "updatedAt"
type TagsUsage = "all" | "used" | "unused"
export type TagsQuery = {
  query: string
  usage: TagsUsage
  sort: TagsSort
  dir: SortDirection
  page: number
  pageSize: number
}

export type TagRow = {
  id: string
  name: string
  slug: string
  postCount: number
  blockedByOtherPosts: boolean
  updatedAt: string | null
}

export type TagOption = { name: string; slug: string }

export type BlogPostsScope = { kind: "all" } | { kind: "own"; authorId: string }

export type PagedResult<TRow> = {
  rows: TRow[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  from: number
  to: number
}

const BLOG_POSTS_SORT_KEYS = [
  "title",
  "slug",
  "status",
  "updatedAt",
] as const satisfies readonly BlogPostsSort[]

const BLOG_POSTS_STATUSES = [
  "all",
  "published",
  "draft",
] as const satisfies readonly BlogPostsStatus[]

const BLOG_POSTS_PAGE_SIZES = [10, 20, 50, 100] as const
const DEFAULT_PAGE_SIZE = 10

const TAGS_SORT_KEYS = [
  "name",
  "slug",
  "postCount",
  "updatedAt",
] as const satisfies readonly TagsSort[]

const TAGS_USAGE = [
  "all",
  "used",
  "unused",
] as const satisfies readonly TagsUsage[]

const TAGS_PAGE_SIZES = [10, 20, 50, 100] as const

function pageResult<TRow>(
  rows: TRow[],
  total: number,
  pageRequested: number,
  pageSize: number
): PagedResult<TRow> {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(pageRequested, 1), pageCount)
  const start = (page - 1) * pageSize
  const from = total === 0 ? 0 : start + 1
  const to = total === 0 ? 0 : Math.min(start + rows.length, total)
  return { rows, total, page, pageSize, pageCount, from, to }
}

function postWhere(query: BlogPostsQuery): Prisma.PostWhereInput {
  const where: Prisma.PostWhereInput = {}

  if (query.status === "published") where.published = true
  if (query.status === "draft") where.published = false
  if (query.tags.length) {
    // AND semantics: a post must carry every selected tag.
    where.AND = query.tags.map((slug) => ({
      tags: { some: { tag: { slug } } },
    }))
  }
  if (query.authorId !== "all") {
    where.authorId = query.authorId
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

function postOrderBy(
  query: BlogPostsQuery
): Prisma.PostOrderByWithRelationInput[] {
  const dir = query.dir
  const sort = query.sort
  if (sort === "title") return [{ title: dir }, { id: "asc" }]
  if (sort === "slug") return [{ slug: dir }, { id: "asc" }]
  if (sort === "status") return [{ published: dir }, { id: "asc" }]
  return [{ updatedAt: dir }, { id: "asc" }]
}

function tagOrderBy(query: TagsQuery): Prisma.TagOrderByWithRelationInput[] {
  const dir = query.dir
  if (query.sort === "name") return [{ name: dir }, { id: "asc" }]
  if (query.sort === "slug") return [{ slug: dir }, { id: "asc" }]
  if (query.sort === "postCount")
    return [{ posts: { _count: dir } }, { id: "asc" }]
  return [{ updatedAt: dir }, { id: "asc" }]
}

function tagWhere(query: TagsQuery): Prisma.TagWhereInput {
  const where: Prisma.TagWhereInput = {}
  const search = query.query.trim()
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
    ]
  }
  if (query.usage === "used") where.posts = { some: {} }
  if (query.usage === "unused") where.posts = { none: {} }
  return where
}

export async function getBlogPosts(
  query: BlogPostsQuery,
  companyId: string
): Promise<PagedResult<BlogPostRow>> {
  const where: Prisma.PostWhereInput = {
    ...postWhere(query),
    companyId,
  }
  const total = await prisma.post.count({ where })

  if (query.tags.length) {
    const knownTags = await prisma.tag.findMany({
      where: { companyId, slug: { in: query.tags } },
      select: { slug: true },
    })
    if (knownTags.length !== query.tags.length) {
      return pageResult([], 0, 1, query.pageSize)
    }
  }

  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize

  const posts = await prisma.post.findMany({
    where,
    orderBy: postOrderBy(query),
    skip,
    take: query.pageSize,
    include: {
      tags: { include: { tag: true }, orderBy: { tag: { name: "asc" } } },
      author: { select: { publicName: true, name: true } },
      company: { select: { slug: true } },
    },
  })

  const rows = posts.map((post) => ({
    id: post.id,
    title: post.title,
    slug: post.slug,
    published: post.published,
    authorId: post.authorId,
    authorName: getAuthorDisplayName(post.author) ?? "—",
    companySlug: post.company.slug,
    tags: post.tags.map((item) => ({
      name: item.tag.name,
      slug: item.tag.slug,
    })),
    updatedAt: post.updatedAt.toISOString(),
  }))

  return pageResult(rows, total, page, query.pageSize)
}

export async function getTags(
  query: TagsQuery,
  companyId: string
): Promise<PagedResult<TagRow>> {
  const where: Prisma.TagWhereInput = { ...tagWhere(query), companyId }
  const total = await prisma.tag.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize

  const tags = await prisma.tag.findMany({
    where,
    orderBy: tagOrderBy(query),
    skip,
    take: query.pageSize,
    include: {
      _count: { select: { posts: true } },
    },
  })

  const rows = tags.map((tag) => ({
    id: tag.id,
    name: tag.name,
    slug: tag.slug,
    postCount: tag._count.posts,
    // Kept field name for the table UI: deletion is blocked while any
    // company post uses the tag.
    blockedByOtherPosts: tag._count.posts > 0,
    updatedAt: tag.updatedAt?.toISOString() ?? null,
  }))

  return pageResult(rows, total, page, query.pageSize)
}

export async function getBlogAuthorOptions(
  companyId: string
): Promise<BlogAuthorOption[]> {
  const authors = await prisma.user.findMany({
    where: { posts: { some: { companyId } } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, publicName: true },
  })
  return authors
    .map((author) => ({
      id: author.id,
      label: getAuthorDisplayName(author) ?? author.name,
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

export async function getBlogTagOptions(
  companyId: string
): Promise<TagOption[]> {
  return prisma.tag.findMany({
    where: { companyId },
    orderBy: { name: "asc" },
    select: { name: true, slug: true },
  })
}

export function parseBlogPostsQuery(
  params: RawSearchParams | URLSearchParams
): BlogPostsQuery {
  return {
    query: readString(params, "query", "", 120),
    status: readEnum(params, "status", BLOG_POSTS_STATUSES, "all"),
    tags: readMultiParam(params, "tag").filter((slug) => slug !== "all"),
    authorId: readString(params, "authorId", "all", 120) || "all",
    sort: readEnum(params, "sort", BLOG_POSTS_SORT_KEYS, "updatedAt"),
    dir: readSortDirection(params, "dir", "desc"),
    page: readPositiveInteger(params, "page", 1),
    pageSize: readPageSize(
      params,
      "pageSize",
      DEFAULT_PAGE_SIZE,
      BLOG_POSTS_PAGE_SIZES
    ),
  }
}

export function parseTagsQuery(
  params: RawSearchParams | URLSearchParams
): TagsQuery {
  return {
    query: readString(params, "query", "", 120),
    usage: readEnum(params, "usage", TAGS_USAGE, "all"),
    sort: readEnum(params, "sort", TAGS_SORT_KEYS, "name"),
    dir: readSortDirection(params, "dir", "asc"),
    page: readPositiveInteger(params, "page", 1),
    pageSize: readPageSize(
      params,
      "pageSize",
      DEFAULT_PAGE_SIZE,
      TAGS_PAGE_SIZES
    ),
  }
}
