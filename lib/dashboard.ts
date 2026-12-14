import { prisma } from "@/lib/db"

export type DashboardPost = {
  id: string
  title: string
  slug: string
  published: boolean
  companySlug: string
  updatedAt: string
  views: number
}

export async function getDashboardStats(companyId: string) {
  const [
    totalPublished,
    totalDrafts,
    totalTags,
    unusedTags,
    viewAggregate,
    recentlyUpdated,
    topPosts,
  ] = await Promise.all([
    prisma.post.count({ where: { companyId, published: true } }),
    prisma.post.count({ where: { companyId, published: false } }),
    prisma.tag.count({ where: { companyId } }),
    prisma.tag.count({ where: { companyId, posts: { none: {} } } }),
    prisma.postStat.aggregate({
      _sum: { views: true },
      where: { post: { companyId } },
    }),
    prisma.post.findMany({
      where: { companyId },
      orderBy: { updatedAt: "desc" },
      take: 5,
      include: { stat: true, company: { select: { slug: true } } },
    }),
    prisma.post.findMany({
      where: { companyId, published: true },
      orderBy: [{ stat: { views: "desc" } }, { updatedAt: "desc" }],
      take: 5,
      include: { stat: true, company: { select: { slug: true } } },
    }),
  ])

  function mapPost(post: {
    id: string
    title: string
    slug: string
    published: boolean
    company: { slug: string }
    updatedAt: Date
    stat: { views: number } | null
  }): DashboardPost {
    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      published: post.published,
      companySlug: post.company.slug,
      updatedAt: post.updatedAt.toISOString(),
      views: post.stat?.views ?? 0,
    }
  }

  return {
    totalPublished,
    totalDrafts,
    totalPosts: totalPublished + totalDrafts,
    totalTags,
    unusedTags,
    totalViews: viewAggregate._sum.views ?? 0,
    recentlyUpdated: recentlyUpdated.map(mapPost),
    topPosts: topPosts.map(mapPost),
  }
}
