"use server"

import sharp from "sharp"

import { requireCommerceFeature, requireFeature } from "@/lib/auth/session"
import { putCoverImage, uploadMaxBytes } from "@/lib/storage"

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])

export type UploadCoverResult =
  { ok: true; url: string } | { ok: false; error: string }

/**
 * Upload + optimize a cover image for posts or offerings.
 *
 * Pipeline: MIME/size check → sharp center-crop to 16:9 (the rendered
 * cover aspect everywhere in the app) at ≤1600×900 → WebP q78 → storage
 * driver (local `public/uploads` or Supabase Storage). Filenames are
 * generated; client-provided names are never used.
 */
export async function uploadCoverImageAction(
  formData: FormData
): Promise<UploadCoverResult> {
  const domain = String(formData.get("domain") ?? "")
  if (domain !== "posts" && domain !== "offerings") {
    return { ok: false, error: "Unknown upload domain." }
  }

  // Feature-gated per domain; companyId always comes from the server-side
  // tenant context, never from the client.
  const tenant =
    domain === "posts"
      ? await requireFeature("posts")
      : await requireCommerceFeature("offerings")

  const file = formData.get("file")
  if (!(file instanceof File)) {
    return { ok: false, error: "No file provided." }
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return { ok: false, error: "Only JPEG, PNG, and WebP images are allowed." }
  }
  if (file.size === 0) {
    return { ok: false, error: "The selected file is empty." }
  }
  const maxMb = Math.round(uploadMaxBytes() / (1024 * 1024))
  if (file.size > uploadMaxBytes()) {
    return { ok: false, error: `Image is too large (max ${maxMb} MB).` }
  }

  const input = Buffer.from(await file.arrayBuffer())
  let optimized: Buffer
  try {
    optimized = await sharp(input)
      .rotate() // respect EXIF orientation
      .resize({ width: 1600, height: 900, fit: "cover", position: "center" })
      .webp({ quality: 78 })
      .toBuffer()
  } catch {
    return {
      ok: false,
      error:
        "Could not process the image. Make sure it is a valid JPEG, PNG, or WebP file.",
    }
  }

  try {
    const stored = await putCoverImage(tenant.companyId, optimized)
    return { ok: true, url: stored.url }
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Upload failed. Try again.",
    }
  }
}
