import type { MetadataRoute } from "next"

import {
  getPublicStoreCompaniesForSitemap,
  getPublishedOfferingsForSitemap,
} from "@/lib/commerce/queries"
import {
  DEFAULT_COMPANY_SLUG,
  getPublicCompaniesForSitemap,
  getPublishedPostsForSitemap,
} from "@/lib/public-posts"
import { getSiteUrl } from "@/lib/site"

export const revalidate = 60

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl()
  const [posts, companies, storeCompanies, offerings] = await Promise.all([
    getPublishedPostsForSitemap(),
    getPublicCompaniesForSitemap(),
    getPublicStoreCompaniesForSitemap(),
    getPublishedOfferingsForSitemap(),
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

  const shopEntries: MetadataRoute.Sitemap = storeCompanies.map((company) => ({
    url: `${baseUrl}/company/${company.slug}/shop`,
    lastModified: latestModified,
  }))

  const offeringEntries: MetadataRoute.Sitemap = offerings.map((offering) => ({
    url: `${baseUrl}/company/${offering.company.slug}/shop/${offering.slug}`,
    lastModified: offering.updatedAt,
  }))

  return [
    { url: `${baseUrl}/`, lastModified: latestModified },
    { url: `${baseUrl}/posts`, lastModified: latestModified },
    { url: `${baseUrl}/companies`, lastModified: latestModified },
    ...companyEntries,
    ...postEntries,
    ...shopEntries,
    ...offeringEntries,
  ]
}
