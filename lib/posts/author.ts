export type PostAuthorLike =
  | {
      publicName?: string | null
      name?: string | null
    }
  | null
  | undefined

/**
 * Public byline for a user: their public name when set, otherwise their
 * full name. Returns null when there is no usable author record.
 */
export function getAuthorDisplayName(author: PostAuthorLike): string | null {
  const publicName = author?.publicName?.trim()
  if (publicName) return publicName
  const name = author?.name?.trim()
  return name || null
}

/**
 * Byline for a post, derived live from its author. Orphaned posts
 * (deleted author) fall back to the site name.
 */
export function getPostAuthorName(post: { author?: PostAuthorLike }): string {
  return getAuthorDisplayName(post.author) ?? "Freeflow"
}
