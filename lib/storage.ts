import { randomUUID } from "node:crypto"
import { mkdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

import { createClient } from "@supabase/supabase-js"

/**
 * Cover image storage, selected by `STORAGE_DRIVER`:
 * - `local` (default): writes under `public/uploads/` and serves the files
 *   same-origin at `/uploads/...`. Requires a writable, persistent
 *   filesystem (single-server deploys — not serverless/ephemeral hosts).
 * - `supabase`: a public-read Supabase Storage bucket (needs
 *   SUPABASE_STORAGE_URL, SUPABASE_STORAGE_BUCKET, SUPABASE_SERVICE_ROLE_KEY).
 *
 * S3/GCS can be added later behind this same seam. Objects are only ever
 * deleted when `isOwnedStorageUrl` recognises them — external URLs (e.g.
 * placehold.co covers) are never touched.
 */

export type StoredCover = {
  /** Publicly reachable URL: same-origin `/uploads/...` or the bucket URL. */
  url: string
  /** Driver-scoped object key/path within the bucket or uploads dir. */
  key: string
}

const LOCAL_PREFIX = "/uploads/"
const DEFAULT_MAX_MB = 8

export function storageDriver(): "local" | "supabase" {
  return process.env.STORAGE_DRIVER === "supabase" ? "supabase" : "local"
}

export function uploadMaxBytes(): number {
  const parsed = Number(process.env.UPLOAD_MAX_MB)
  const mb = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_MB
  return Math.round(mb * 1024 * 1024)
}

function uploadsRoot(): string {
  return path.resolve(process.cwd(), "public", "uploads")
}

function supabaseConfig() {
  const url = process.env.SUPABASE_STORAGE_URL?.trim().replace(/\/+$/, "")
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !bucket || !serviceKey) {
    throw new Error(
      "Supabase storage is not configured. Set SUPABASE_STORAGE_URL, SUPABASE_STORAGE_BUCKET, and SUPABASE_SERVICE_ROLE_KEY."
    )
  }
  return { url, bucket, serviceKey }
}

function supabaseClient() {
  const { url, serviceKey } = supabaseConfig()
  return createClient(url, serviceKey, { auth: { persistSession: false } })
}

/** Store an optimized cover image; returns its public URL + object key. */
export async function putCoverImage(
  companyId: string,
  data: Buffer,
  contentType = "image/webp"
): Promise<StoredCover> {
  const key = `covers/${companyId}/${randomUUID()}.webp`

  if (storageDriver() === "supabase") {
    const { bucket } = supabaseConfig()
    const client = supabaseClient()
    const { error } = await client.storage
      .from(bucket)
      .upload(key, data, { contentType, upsert: false })
    if (error) {
      throw new Error(`Supabase storage upload failed: ${error.message}`)
    }
    return {
      url: client.storage.from(bucket).getPublicUrl(key).data.publicUrl,
      key,
    }
  }

  const target = path.join(uploadsRoot(), key)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, data)
  return { url: `${LOCAL_PREFIX}${key}`, key }
}

/** True when a URL points at storage this app manages (never external hosts). */
export function isOwnedStorageUrl(url: string): boolean {
  if (url.startsWith(LOCAL_PREFIX)) return true
  const parsed = parseSupabasePublicUrl(url)
  return parsed !== null
}

function parseSupabasePublicUrl(
  url: string
): { bucket: string; key: string } | null {
  let config: { url: string; bucket: string }
  try {
    const { url: baseUrl, bucket } = supabaseConfig()
    config = { url: baseUrl, bucket }
  } catch {
    return null
  }
  const prefix = `${config.url}/storage/v1/object/public/${config.bucket}/`
  if (!url.startsWith(prefix)) return null
  const key = url.slice(prefix.length)
  return key.length > 0 ? { bucket: config.bucket, key } : null
}

/**
 * Best-effort delete of a stored cover (retried once; failures are logged,
 * never thrown — callers run this after the DB delete so a failed storage
 * call can only orphan an object, never break a live record).
 */
export async function deleteStoredObject(url: string): Promise<void> {
  if (!url || !isOwnedStorageUrl(url)) return

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      if (url.startsWith(LOCAL_PREFIX)) {
        const key = url.slice(LOCAL_PREFIX.length)
        const target = path.resolve(uploadsRoot(), key)
        // Guard against path traversal out of the uploads directory.
        if (!target.startsWith(uploadsRoot() + path.sep)) return
        await unlink(target)
      } else {
        const parsed = parseSupabasePublicUrl(url)
        if (!parsed) return
        const { bucket, serviceKey } = supabaseConfig()
        const client = createClient(
          process.env.SUPABASE_STORAGE_URL!.trim().replace(/\/+$/, ""),
          serviceKey,
          { auth: { persistSession: false } }
        )
        const { error } = await client.storage.from(bucket).remove([parsed.key])
        if (error) throw new Error(error.message)
      }
      return
    } catch (error) {
      if (attempt === 1) {
        console.error("[storage] failed to delete object", url, error)
      }
    }
  }
}
