"use server"

import { dateKeyToDbDate, getDateKey } from "@/lib/analytics/views"
import { prisma } from "@/lib/db"

const VISITOR_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function normalizeVisitorId(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().toLowerCase()
  return VISITOR_ID_PATTERN.test(trimmed) ? trimmed : null
}

export async function recordPostView(
  postId: string,
  visitorId?: string | null
): Promise<{ ok: boolean }> {
  if (!postId || typeof postId !== "string") return { ok: false }

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, published: true },
  })
  if (!post?.published) return { ok: false }

  const visitor = normalizeVisitorId(visitorId)
  const date = dateKeyToDbDate(getDateKey())
  const lastViewedAt = new Date()

  await prisma.$transaction(async (tx) => {
    let isUniqueToday = false
    if (visitor) {
      const claim = await tx.postVisitorDaily.createMany({
        data: [{ postId: post.id, date, visitorId: visitor }],
        skipDuplicates: true,
      })
      isUniqueToday = claim.count > 0
    }

    await tx.postDailyStat.upsert({
      where: { postId_date: { postId: post.id, date } },
      create: {
        postId: post.id,
        date,
        views: 1,
        uniqueViews: isUniqueToday ? 1 : 0,
      },
      update: {
        views: { increment: 1 },
        ...(isUniqueToday ? { uniqueViews: { increment: 1 } } : {}),
      },
    })

    await tx.postStat.upsert({
      where: { postId: post.id },
      create: { postId: post.id, views: 1, lastViewedAt },
      update: { views: { increment: 1 }, lastViewedAt },
    })
  })

  return { ok: true }
}
