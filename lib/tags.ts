import { revalidatePath } from "next/cache"

import { requireWriterFeature } from "@/lib/auth-session"
import { prisma } from "@/lib/db"
import { slugify } from "@/lib/content"
import { normalizeTagInput, tagInputSchema } from "@/lib/validations/tag"

export type ActionResult =
  | { ok: true; id?: string; slug?: string }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string[]> }

function safeError(formError = "Something went wrong. Please try again.") {
  return { ok: false as const, formError }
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

function revalidateTagPaths(oldSlug?: string | null, newSlug?: string | null) {
  revalidatePath("/admin/posts")
  revalidatePath("/admin/tags")
  revalidatePath("/admin/tags/[id]/edit", "page")
  revalidatePath("/post/[slug]", "page")
  revalidatePath("/sitemap.xml")
  revalidatePath("/")
  if (oldSlug) revalidatePath(`/tag/${oldSlug}`)
  if (newSlug) revalidatePath(`/tag/${newSlug}`)
}

async function uniqueTagSlug(
  companyId: string,
  base: string,
  excludeId?: string
) {
  const baseSlug = slugify(base) || `tag-${Date.now().toString(36)}`
  let candidate = baseSlug
  let suffix = 2
  for (;;) {
    const existing = await prisma.tag.findFirst({
      where: { companyId, slug: candidate },
      select: { id: true },
    })
    if (!existing || existing.id === excludeId) return candidate
    candidate = `${baseSlug}-${suffix}`
    suffix += 1
  }
}

export async function createTag(input: unknown): Promise<ActionResult> {
  const session = await requireWriterFeature("tags")

  let parsed
  try {
    parsed = normalizeTagInput(tagInputSchema.parse(input))
  } catch (error) {
    return validationError(error)
  }

  try {
    const slug = await uniqueTagSlug(
      session.companyId,
      parsed.slug || parsed.name
    )
    const tag = await prisma.tag.create({
      data: {
        companyId: session.companyId,
        name: parsed.name,
        slug,
        description: parsed.description,
      },
    })
    revalidateTagPaths(null, tag.slug)
    return { ok: true, id: tag.id, slug: tag.slug }
  } catch {
    return safeError()
  }
}

export async function updateTag(
  id: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireWriterFeature("tags")
  if (!id || typeof id !== "string") return safeError("Missing tag id.")

  let parsed
  try {
    parsed = normalizeTagInput(tagInputSchema.parse(input))
  } catch (error) {
    return validationError(error)
  }

  try {
    const current = await prisma.tag.findFirst({
      where: { id, companyId: session.companyId },
    })
    if (!current) return safeError("Tag not found.")

    const slug = await uniqueTagSlug(
      session.companyId,
      parsed.slug || parsed.name,
      id
    )
    const data = {
      name: parsed.name,
      slug,
      description: parsed.description,
    }
    const actualChange = Object.entries(data).some(
      ([key, value]) => current[key as keyof typeof current] !== value
    )

    const updated = await prisma.tag.update({
      where: { id },
      data: actualChange ? { ...data, updatedAt: new Date() } : {},
    })

    revalidateTagPaths(current.slug, updated.slug)
    return { ok: true, id, slug: updated.slug }
  } catch {
    return safeError()
  }
}

export async function deleteTag(id: string): Promise<ActionResult> {
  const session = await requireWriterFeature("tags")
  if (!id || typeof id !== "string") return safeError("Missing tag id.")

  try {
    const current = await prisma.tag.findFirst({
      where: { id, companyId: session.companyId },
      include: { _count: { select: { posts: true } } },
    })
    if (!current) return safeError("Tag not found.")

    if (current._count.posts > 0) {
      return safeError(
        "This tag is used by posts in this company. Remove it from those posts first."
      )
    }

    await prisma.tag.delete({ where: { id } })
    revalidateTagPaths(current.slug, null)
    return { ok: true, id }
  } catch {
    return safeError()
  }
}

export async function getTagForEdit(id: string) {
  const session = await requireWriterFeature("tags")
  return prisma.tag.findFirst({
    where: { id, companyId: session.companyId },
    include: { _count: { select: { posts: true } } },
  })
}
