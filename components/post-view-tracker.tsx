"use client"

import { useEffect, useRef } from "react"

import { recordPostView } from "@/lib/actions/views"

const VISITOR_ID_KEY = "freeflow:visitorId"
const COOLDOWN_MS = 30 * 60 * 1000
const VISITOR_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function lastViewKey(slug: string) {
  return `freeflow:lastView:${slug}`
}

function randomUuid(): string | null {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID()
    }
  } catch {
    // fall through to the manual generator
  }
  try {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  } catch {
    return null
  }
}

/** Persistent anonymous browser id; null when storage is unavailable. */
function getOrCreateVisitorId(): string | null {
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_KEY)
    if (existing && VISITOR_ID_PATTERN.test(existing)) return existing
    const created = randomUuid()
    if (created) window.localStorage.setItem(VISITOR_ID_KEY, created)
    return created
  } catch {
    return null
  }
}

function isWithinCooldown(slug: string): boolean {
  try {
    const raw = window.localStorage.getItem(lastViewKey(slug))
    const last = raw ? Number.parseInt(raw, 10) : Number.NaN
    return Number.isFinite(last) && Date.now() - last < COOLDOWN_MS
  } catch {
    return false
  }
}

function markCounted(slug: string) {
  try {
    window.localStorage.setItem(lastViewKey(slug), String(Date.now()))
  } catch {
    // Storage unavailable: the in-memory ref guard still applies.
  }
}

export function PostViewTracker({ slug }: { slug: string }) {
  const viewedSlug = useRef<string | null>(null)

  useEffect(() => {
    if (viewedSlug.current === slug) return
    if (isWithinCooldown(slug)) return
    viewedSlug.current = slug

    void (async () => {
      try {
        const result = await recordPostView(slug, getOrCreateVisitorId())
        if (result.ok) {
          markCounted(slug)
        } else {
          viewedSlug.current = null
        }
      } catch {
        viewedSlug.current = null
      }
    })()
  }, [slug])

  return null
}
