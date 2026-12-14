import type { MetadataRoute } from "next"

import {
  DEFAULT_COMPANY_SLUG,
  getPublicCompaniesForSitemap,
  getPublishedPostsForSitemap,
} from "@/lib/public-posts"
import { getSiteUrl } from "@/lib/site"

export const revalidate = 60

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl()
  const [posts, companies] = await Promise.all([
    getPublishedPostsForSitemap(),
    getPublicCompaniesForSitemap(),
  ])
  const latestModified = posts[0]?.updatedAt

  const companyEntries: MetadataRoute.Sitemap = companies
    .filter((company) => company.slug !== DEFAULT_COMPANY_SLUG)
    .map((company) => ({
      url: `${baseUrl}/company/${company.slug}`,
      lastModified: latestModified,
    }))

  const postEntries: MetadataRoute.Sitemap = posts.map((post) => ({
    url:
      post.company.slug === DEFAULT_COMPANY_SLUG
        ? `${baseUrl}/post/${post.slug}`
        : `${baseUrl}/company/${post.company.slug}/${post.slug}`,
    lastModified: post.updatedAt,
  }))

  return [
    { url: `${baseUrl}/`, lastModified: latestModified },
    { url: `${baseUrl}/posts`, lastModified: latestModified },
    ...companyEntries,
    ...postEntries,
  ]
}
