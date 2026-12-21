/**
 * Deterministic cover palettes for title-generated covers (dev.to style).
 * The same seed (title + content id) always maps to the same gradient, so
 * the on-page hero band and the generated OG/social image match.
 */

const PALETTES: ReadonlyArray<{ from: string; to: string }> = [
  { from: "#4f46e5", to: "#7c3aed" }, // indigo → violet
  { from: "#0d9488", to: "#059669" }, // teal → emerald
  { from: "#e11d48", to: "#f97316" }, // rose → orange
  { from: "#2563eb", to: "#06b6d4" }, // blue → cyan
  { from: "#9333ea", to: "#db2777" }, // purple → pink
  { from: "#d97706", to: "#dc2626" }, // amber → red
  { from: "#059669", to: "#65a30d" }, // emerald → lime
  { from: "#475569", to: "#0f172a" }, // slate
]

export function coverPalette(seed: string): { from: string; to: string } {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(i)
    hash |= 0
  }
  return PALETTES[Math.abs(hash) % PALETTES.length]
}

export function coverGradient(seed: string): string {
  const { from, to } = coverPalette(seed)
  return `linear-gradient(135deg, ${from}, ${to})`
}

/**
 * URL of the generated social-cover image for a post/offering without an
 * uploaded cover. The `v` parameter (content updatedAt) busts the immutable
 * cache when the title changes.
 */
export function socialCoverUrl(
  kind: "post" | "offering",
  id: string,
  updatedAt: Date | string
): string {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.BETTER_AUTH_URL ||
    "http://localhost:3000"
  const version =
    typeof updatedAt === "string" ? updatedAt : updatedAt.toISOString()
  return `${base.replace(/\/+$/, "")}/api/social-covers/${kind}/${id}?v=${encodeURIComponent(version)}`
}
