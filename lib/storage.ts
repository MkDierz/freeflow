import { randomUUID } from "node:crypto"
import { mkdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"

/**
 * Cover image storage, selected by `STORAGE_DRIVER`:
 * - `local` (default): writes under `public/uploads/` and serves the files
 *   same-origin at `/uploads/...`. Requires a writable, persistent
 *   filesystem (single-server deploys — not serverless/ephemeral hosts).
 * - `s3`: any S3-compatible service — AWS S3 (no endpoint), Supabase
 *   Storage (S3 protocol), Cloudflare R2, MinIO, ...
 *
 * Supabase example (Storage → Settings → S3 in the dashboard gives the
 * endpoint, region, and access keys):
 *
 *   STORAGE_DRIVER=s3
 *   S3_BUCKET=freeflow-uploads
 *   S3_REGION=<project region>
 *   S3_ACCESS_KEY_ID=<s3 access key id>
 *   S3_SECRET_ACCESS_KEY=<s3 secret access key>
 *   S3_ENDPOINT=https://<project-ref>.storage.supabase.co/storage/v1/s3
 *   S3_PUBLIC_BASE_URL=https://<project-ref>.storage.supabase.co/storage/v1/object/public/freeflow-uploads
 *
 * For plain AWS S3, omit S3_ENDPOINT (the public URL base is derived as
 * `https://<bucket>.s3.<region>.amazonaws.com`). Custom endpoints require
 * `S3_PUBLIC_BASE_URL` because public-URL shapes differ per provider. The
 * bucket must allow public reads of cover objects (they are public by
 * definition — pages link them without signing).
 *
 * Objects are only ever deleted when `isOwnedStorageUrl` recognises them —
 * external URLs (e.g. placehold.co covers) are never touched.
 */

export type StoredCover = {
  /** Publicly reachable URL: same-origin `/uploads/...` or the bucket URL. */
  url: string
  /** Driver-scoped object key/path within the bucket or uploads dir. */
  key: string
}

const LOCAL_PREFIX = "/uploads/"
const DEFAULT_MAX_MB = 8

export function storageDriver(): "local" | "s3" {
  return process.env.STORAGE_DRIVER === "s3" ? "s3" : "local"
}

export function uploadMaxBytes(): number {
  const parsed = Number(process.env.UPLOAD_MAX_MB)
  const mb = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_MB
  return Math.round(mb * 1024 * 1024)
}

function uploadsRoot(): string {
  return path.resolve(process.cwd(), "public", "uploads")
}

type S3Config = {
  bucket: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  endpoint?: string
  forcePathStyle: boolean
  publicBaseUrl: string
}

function s3Config(): S3Config {
  const bucket = process.env.S3_BUCKET?.trim()
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim()
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "S3 storage is not configured. Set S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY."
    )
  }

  const endpoint = process.env.S3_ENDPOINT?.trim() || undefined
  const region = process.env.S3_REGION?.trim() || "us-east-1"
  const explicitPublic = process.env.S3_PUBLIC_BASE_URL?.trim().replace(
    /\/+$/,
    ""
  )
  let publicBaseUrl = explicitPublic
  if (!publicBaseUrl) {
    if (endpoint) {
      throw new Error(
        "S3_PUBLIC_BASE_URL is required when S3_ENDPOINT is set — the public URL shape differs per provider (e.g. https://<ref>.storage.supabase.co/storage/v1/object/public/<bucket> for Supabase)."
      )
    }
    publicBaseUrl = `https://${bucket}.s3.${region}.amazonaws.com`
  }

  const pathStyleOverride =
    process.env.S3_FORCE_PATH_STYLE?.trim().toLowerCase()
  return {
    bucket,
    region,
    accessKeyId,
    secretAccessKey,
    endpoint,
    forcePathStyle:
      pathStyleOverride === "true" ||
      (endpoint !== undefined && pathStyleOverride !== "false"),
    publicBaseUrl,
  }
}

let cachedClient: { key: string; client: S3Client } | null = null

function s3Client(): S3Client {
  const config = s3Config()
  const cacheKey = [
    config.endpoint ?? "",
    config.region,
    config.bucket,
    config.accessKeyId,
  ].join("|")
  if (!cachedClient || cachedClient.key !== cacheKey) {
    cachedClient = {
      key: cacheKey,
      client: new S3Client({
        region: config.region,
        ...(config.endpoint ? { endpoint: config.endpoint } : {}),
        forcePathStyle: config.forcePathStyle,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      }),
    }
  }
  return cachedClient.client
}

/** Store an optimized cover image; returns its public URL + object key. */
export async function putCoverImage(
  companyId: string,
  data: Buffer,
  contentType = "image/webp"
): Promise<StoredCover> {
  const key = `covers/${companyId}/${randomUUID()}.webp`

  if (storageDriver() === "s3") {
    const config = s3Config()
    await s3Client().send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
        // Cover filenames are content-unique (uuid) — cache hard at the edge.
        CacheControl: "public, max-age=31536000, immutable",
      })
    )
    return { url: `${config.publicBaseUrl}/${key}`, key }
  }

  const target = path.join(uploadsRoot(), key)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, data)
  return { url: `${LOCAL_PREFIX}${key}`, key }
}

function parseS3PublicUrl(url: string): { bucket: string; key: string } | null {
  let config: S3Config
  try {
    config = s3Config()
  } catch {
    return null
  }
  const prefix = `${config.publicBaseUrl}/`
  if (!url.startsWith(prefix)) return null
  const key = url.slice(prefix.length)
  return key.length > 0 ? { bucket: config.bucket, key } : null
}

/** True when a URL points at storage this app manages (never external hosts). */
export function isOwnedStorageUrl(url: string): boolean {
  if (url.startsWith(LOCAL_PREFIX)) return true
  return parseS3PublicUrl(url) !== null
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
        const parsed = parseS3PublicUrl(url)
        if (!parsed) return
        await s3Client().send(
          new DeleteObjectCommand({
            Bucket: parsed.bucket,
            Key: parsed.key,
          })
        )
      }
      return
    } catch (error) {
      if (attempt === 1) {
        console.error("[storage] failed to delete object", url, error)
      }
    }
  }
}
