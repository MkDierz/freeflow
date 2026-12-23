import { headers } from "next/headers"

import { auth } from "@/lib/auth/server"
import { prisma } from "@/lib/db"
import { getCompanyBySlug } from "@/lib/posts/public"

export type CompanyBlog = {
  id: string
  name: string
  slug: string
  blogVisibility: "PUBLIC" | "PRIVATE" | "DISABLED"
  blogDisplayName: string | null
  blogDescription: string | null
  logoUrl: string | null
  disabled: boolean
}

/**
 * Resolve a company blog for public routing. Returns the company only when
 * the reader may see it: PUBLIC blogs for everyone, PRIVATE blogs only for
 * signed-in members of that company. DISABLED/missing/private-to-outsiders
 * all collapse to null so callers render a plain 404.
 */
export async function resolveCompanyBlog(
  slug: string
): Promise<CompanyBlog | null> {
  const company = await getCompanyBySlug(slug)
  if (!company || company.disabled) return null
  if (company.blogVisibility === "PUBLIC") return company
  if (company.blogVisibility === "DISABLED") return null

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const membership = await prisma.companyMembership.findFirst({
    where: {
      userId: session.user.id,
      companyId: company.id,
      disabled: false,
      company: { disabled: false },
      user: { disabled: false },
    },
    select: { id: true },
  })
  return membership ? company : null
}

export function companyDisplayName(company: {
  blogDisplayName: string | null
  name: string
}) {
  return company.blogDisplayName?.trim() || company.name
}
