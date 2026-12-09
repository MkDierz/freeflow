import { prisma } from "@/lib/db"

export type DashboardPost = {
  id: string
  title: string
  slug: string
  published: boolean
  updatedAt: string
  views: number
}

export async function getDashboardStats() {
  const [
    totalPublished,
    totalDrafts,
    totalTags,
    unusedTags,
    viewAggregate,
    recentlyUpdated,
    topPosts,
  ] = await Promise.all([
    prisma.post.count({ where: { published: true } }),
    prisma.post.count({ where: { published: false } }),
    prisma.tag.count(),
    prisma.tag.count({ where: { posts: { none: {} } } }),
    prisma.postStat.aggregate({ _sum: { views: true } }),
    prisma.post.findMany({
      orderBy: { updatedAt: "desc" },
      take: 5,
      include: { stat: true },
    }),
    prisma.post.findMany({
      where: { published: true },
      orderBy: [{ stat: { views: "desc" } }, { updatedAt: "desc" }],
      take: 5,
      include: { stat: true },
    }),
  ])

  function mapPost(post: {
    id: string
    title: string
    slug: string
    published: boolean
    updatedAt: Date
    stat: { views: number } | null
  }): DashboardPost {
    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      published: post.published,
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
