import { slugify } from "@/lib/content"

/** Category names that back system flows; admins/users cannot remove them. */
export const RESERVED_SYSTEM_CATEGORY_NAMES = [
  "adjustment",
  "transfer",
] as const

/**
 * Canonical category name: trimmed, internal whitespace collapsed to one
 * space, forced lowercase (e.g. `"  Web   Hosting "` -> `"web hosting"`).
 */
export function normalizeCategoryName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase()
}

/**
 * Uniqueness key for `(parentId, name)`. Postgres treats NULLs as distinct,
 * so a plain composite unique would allow duplicate root categories; this
 * synthesized key enforces uniqueness uniformly and allows upserts.
 */
export function categoryNameKey(
  parentId: string | null,
  normalizedName: string
) {
  return `${parentId ?? "__root__"}|${normalizedName}`
}

/** Display form of a normalized category name (Title Case; `&` untouched). */
export function formatCategoryName(normalizedName: string): string {
  return normalizedName
    .split(" ")
    .map((word) =>
      word
        .split("-")
        .map((part) =>
          part ? part.charAt(0).toUpperCase() + part.slice(1) : part
        )
        .join("-")
    )
    .join(" ")
}

/** Canonical finance tag slug — same rules as post tag slugs. */
export function normalizeFinanceTagSlug(value: string): string {
  return slugify(value)
}
