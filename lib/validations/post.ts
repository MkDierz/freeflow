import { z } from "zod"

import { sanitizeRichText, slugify } from "@/lib/content"

const optionalString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value === "" ? null : value || null))

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .or(z.literal(""))
  .transform((value) => (value ? value : null))
  .refine((value) => value === null || isSafeUrl(value), "Enter a valid URL")

function isSafeUrl(value: string) {
  try {
    const url = new URL(value)
    return ["http:", "https:"].includes(url.protocol)
  } catch {
    return false
  }
}

/** App-relative upload paths from the local storage driver (`/uploads/...`). */
function isUploadAssetPath(value: string) {
  return (
    value.startsWith("/uploads/") &&
    !value.includes("..") &&
    /^\/uploads\/[\w./-]+$/.test(value)
  )
}

/**
 * Asset URLs for uploaded covers: absolute http(s) OR app-relative
 * `/uploads/...` paths produced by the local storage driver.
 */
const optionalAssetUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .or(z.literal(""))
  .transform((value) => (value ? value : null))
  .refine(
    (value) => value === null || isSafeUrl(value) || isUploadAssetPath(value),
    "Enter a valid URL"
  )

const tagList = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .default([])
  .transform((value) => {
    const raw = Array.isArray(value) ? value : value.split(",")
    const seen = new Set<string>()
    const result: string[] = []
    for (const item of raw) {
      const name = item.trim()
      if (!name) continue
      const key = name.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      result.push(name)
    }
    return result
  })

export const postInputSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(180),
    slug: z
      .string()
      .trim()
      .max(180)
      .optional()
      .nullable()
      .transform((value) => value || null),
    content: z.string().min(1, "Content is required"),
    excerpt: z.string().trim().min(1, "Excerpt is required").max(300),
    tags: tagList,
    published: z.boolean().default(false),
    noIndex: z.boolean().default(false),
    seoTitle: optionalString.pipe(z.string().max(60).nullable()),
    seoDescription: optionalString.pipe(z.string().max(160).nullable()),
    coverImage: optionalAssetUrl,
    coverImageAlt: optionalString,
    canonicalUrl: optionalUrl,
    sanitizeContent: z.boolean().optional(),
  })
  .refine((data) => !data.coverImage || !!data.coverImageAlt, {
    message: "Cover image alt text is required when a cover image is set",
    path: ["coverImageAlt"],
  })

export type PostInput = z.infer<typeof postInputSchema>

export function normalizePostInput(input: PostInput) {
  const slugSource = input.slug || input.title
  return {
    ...input,
    slug: slugify(slugSource),
    content: sanitizeRichText(input.content),
    tags: input.tags,
  }
}
