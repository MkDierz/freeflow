import type { MetadataRoute } from "next"

import { getPublishedPostsForSitemap } from "@/lib/public-posts"
import { getSiteUrl } from "@/lib/site"

export const revalidate = 60

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl()
  const posts = await getPublishedPostsForSitemap()
  const latestModified = posts[0]?.updatedAt

  return [
    { url: `${baseUrl}/`, lastModified: latestModified },
    { url: `${baseUrl}/posts`, lastModified: latestModified },
    ...posts.map((post) => ({
      url: `${baseUrl}/post/${post.slug}`,
      lastModified: post.updatedAt,
    })),
  ]
}
