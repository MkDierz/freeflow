export function getSiteUrl() {
  const value =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.BETTER_AUTH_URL ||
    "http://localhost:3000"
  return value.replace(/\/+$/, "")
}

/**
 * Absolute URL for metadata/JSON-LD: passes http(s) values through and
 * prefixes app-relative asset paths (e.g. uploaded `/uploads/...` covers)
 * with the site URL. OG/Twitter consumers require absolute URLs.
 */
export function absoluteUrl(value: string): string {
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value
  }
  return `${getSiteUrl()}${value.startsWith("/") ? "" : "/"}${value}`
}
