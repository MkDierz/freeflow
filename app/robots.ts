import type { MetadataRoute } from "next"

import { getSiteUrl } from "@/lib/site"

const aiCrawlers = ["GPTBot", "ClaudeBot", "PerplexityBot"]

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl()

  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin/", "/platform/", "/api/"] },
      {
        userAgent: aiCrawlers,
        allow: ["/posts", "/post/"],
        disallow: ["/admin/", "/platform/", "/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
