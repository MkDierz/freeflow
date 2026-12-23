import type { Prisma } from "@prisma/client"
import { revalidatePath } from "next/cache"

import { requireWriterFeature } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { deleteStoredObject } from "@/lib/storage"
import { slugify } from "@/lib/content"
import { normalizePostInput, postInputSchema } from "@/lib/validations/post"

export type ActionResult =
  | { ok: true; id?: string; slug?: string }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string[]> }

function safeError(formError = "Something went wrong. Please try again.") {
  return { ok: false as const, formError }
}

function contentRequiredError(): ActionResult {
  return {
    ok: false,
    formError: "Please check the form.",
    fieldErrors: { content: ["Content is required"] },
  }
}

function validationError(error: unknown): ActionResult {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (
      error as { issues: Array<{ path: (string | number)[]; message: string }> }
    ).issues
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of issues) {
      const key = String(issue.path[0] ?? "form")
      fieldErrors[key] ??= []
      fieldErrors[key].push(issue.message)
    }
    return { ok: false, formError: "Please check the form.", fieldErrors }
  }
  return safeError()
}

function revalidatePostPaths(
  companySlug: string,
  oldSlug?: string | null,
  newSlug?: string | null
) {
  revalidatePath("/admin/posts")
  revalidatePath("/admin/tags")
  revalidatePath("/admin/posts/[id]/edit", "page")
  revalidatePath("/post/[slug]", "page")
  revalidatePath("/company/[slug]", "page")
  revalidatePath("/company/[slug]/[postSlug]", "page")
  revalidatePath("/sitemap.xml")
  revalidatePath("/")
  revalidatePath("/posts")
  revalidatePath(`/company/${companySlug}`)
  if (oldSlug) revalidatePath(`/post/${oldSlug}`)
  if (newSlug) revalidatePath(`/post/${newSlug}`)
  if (oldSlug) revalidatePath(`/company/${companySlug}/${oldSlug}`)
  if (newSlug) revalidatePath(`/company/${companySlug}/${newSlug}`)
}

async function uniquePostSlug(
  companyId: string,
  base: string,
  excludeId?: string
) {
  const baseSlug = slugify(base) || `post-${Date.now().toString(36)}`
  let candidate = baseSlug
  let suffix = 2
  for (;;) {
    const existing = await prisma.post.findFirst({
      where: { companyId, slug: candidate },
      select: { id: true },
    })
    if (!existing || existing.id === excludeId) return candidate
    candidate = `${baseSlug}-${suffix}`
    suffix += 1
  }
}

async function findOrCreateTag(
  tx: Prisma.TransactionClient,
  companyId: string,
  name: string
): Promise<string> {
  const slug = slugify(name) || `tag-${Date.now().toString(36)}`
  const existing = await tx.tag.findFirst({
    where: { companyId, slug },
    select: { id: true },
  })
  if (existing) return existing.id
  const created = await tx.tag.create({ data: { companyId, name, slug } })
  return created.id
}

function tagKeysForNames(names: string[]) {
  return names
    .map((name) => slugify(name))
    .filter(Boolean)
    .sort()
}

function sorted(values: string[]) {
  return [...values].sort()
}

export async function createPost(input: unknown): Promise<ActionResult> {
  const session = await requireWriterFeature("posts")

  let parsed
  try {
    parsed = normalizePostInput(postInputSchema.parse(input))
  } catch (error) {
    return validationError(error)
  }
  if (!parsed.content.trim()) return contentRequiredError()

  try {
    const slug = await uniquePostSlug(
      session.companyId,
      parsed.slug || parsed.title
    )
    const now = new Date()
    const post = await prisma.$transaction(async (tx) => {
      const tagIds: string[] = []
      for (const tagName of parsed.tags) {
        tagIds.push(await findOrCreateTag(tx, session.companyId, tagName))
      }

      return tx.post.create({
        data: {
          companyId: session.companyId,
          title: parsed.title,
          slug,
          content: parsed.content,
          excerpt: parsed.excerpt,
          published: parsed.published,
          noIndex: parsed.noIndex,
          seoTitle: parsed.seoTitle,
          seoDescription: parsed.seoDescription,
          coverImage: parsed.coverImage,
          coverImageAlt: parsed.coverImageAlt,
          canonicalUrl: parsed.canonicalUrl,
          authorId: session.user.id,
          publishedAt: parsed.published ? now : null,
          createdAt: now,
          updatedAt: now,
          tags: tagIds.length
            ? { create: [...new Set(tagIds)].map((tagId) => ({ tagId })) }
            : undefined,
          stat: { create: { views: 0 } },
        },
      })
    })

    revalidatePostPaths(session.tenant.company.slug, null, post.slug)
    return { ok: true, id: post.id, slug: post.slug }
  } catch {
    return safeError()
  }
}

export async function updatePost(
  id: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireWriterFeature("posts")
  if (!id || typeof id !== "string") return safeError("Missing post id.")

  let parsed
  try {
    parsed = normalizePostInput(postInputSchema.parse(input))
  } catch (error) {
    return validationError(error)
  }
  if (!parsed.content.trim()) return contentRequiredError()

  try {
    const current = await prisma.post.findFirst({
      where: { id, companyId: session.companyId },
      include: { tags: { include: { tag: true } } },
    })
    if (!current) return safeError("Post not found.")

    const slug = await uniquePostSlug(
      session.companyId,
      parsed.slug || parsed.title,
      id
    )
    const currentTagKeys = sorted(current.tags.map((item) => item.tag.slug))
    const nextTagKeys = tagKeysForNames(parsed.tags)
    const tagsChanged = currentTagKeys.join("\n") !== nextTagKeys.join("\n")

    const data = {
      title: parsed.title,
      slug,
      content: parsed.content,
      excerpt: parsed.excerpt,
      published: parsed.published,
      noIndex: parsed.noIndex,
      seoTitle: parsed.seoTitle,
      seoDescription: parsed.seoDescription,
      coverImage: parsed.coverImage,
      coverImageAlt: parsed.coverImageAlt,
      canonicalUrl: parsed.canonicalUrl,
    }

    const fieldsChanged = Object.entries(data).some(
      ([key, value]) => current[key as keyof typeof current] !== value
    )
    const actualChange = fieldsChanged || tagsChanged
    const publishedAt = parsed.published
      ? (current.publishedAt ?? new Date())
      : current.publishedAt

    const updated = await prisma.$transaction(async (tx) => {
      if (tagsChanged) {
        const tagIds: string[] = []
        for (const tagName of parsed.tags) {
          tagIds.push(await findOrCreateTag(tx, session.companyId, tagName))
        }
        await tx.postTag.deleteMany({ where: { postId: id } })
        if (tagIds.length) {
          await tx.postTag.createMany({
            data: [...new Set(tagIds)].map((tagId) => ({ postId: id, tagId })),
          })
        }
      }

      return tx.post.update({
        where: { id },
        data: actualChange
          ? { ...data, publishedAt, updatedAt: new Date() }
          : {},
      })
    })

    // A replaced/removed uploaded cover: drop the old object after the DB
    // commit (storage failures only log, never break the post).
    if (current.coverImage && current.coverImage !== parsed.coverImage) {
      await deleteStoredObject(current.coverImage)
    }

    revalidatePostPaths(session.tenant.company.slug, current.slug, updated.slug)
    return { ok: true, id, slug: updated.slug }
  } catch {
    return safeError()
  }
}

export async function deletePost(id: string): Promise<ActionResult> {
  const session = await requireWriterFeature("posts")
  if (!id || typeof id !== "string") return safeError("Missing post id.")

  try {
    const current = await prisma.post.findFirst({
      where: { id, companyId: session.companyId },
      select: { id: true, slug: true, coverImage: true },
    })
    if (!current) return safeError("Post not found.")

    await prisma.post.delete({ where: { id } })
    // DB row is gone; best-effort remove the stored cover so uploads are
    // never orphaned (external URLs are ignored by deleteStoredObject).
    await deleteStoredObject(current.coverImage ?? "")
    revalidatePostPaths(session.tenant.company.slug, current.slug, null)
    return { ok: true, id }
  } catch {
    return safeError()
  }
}

export async function getPostForEdit(id: string) {
  const session = await requireWriterFeature("posts")
  return prisma.post.findFirst({
    where: { id, companyId: session.companyId },
    include: {
      tags: { include: { tag: true }, orderBy: { tag: { name: "asc" } } },
      author: { select: { publicName: true, name: true } },
      stat: true,
      company: { select: { slug: true } },
    },
  })
}
