import { prisma } from "@/lib/db"

export const ANALYTICS_RANGES = [7, 30, 90] as const
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number]

export type DailyViews = {
  /** Calendar date key (YYYY-MM-DD) in the site timezone. */
  date: string
  views: number
  uniqueViews: number
}

export type DailyViewsResult = {
  range: AnalyticsRange
  timeZone: string
  days: DailyViews[]
  totalViews: number
  totalUniqueViews: number
}

const DEFAULT_TIME_ZONE = "Asia/Jakarta"
let cachedTimeZone: string | null = null

export function parseAnalyticsRange(
  value: string | string[] | undefined
): AnalyticsRange {
  const raw = Array.isArray(value) ? value[0] : value
  const parsed = Number.parseInt(raw ?? "", 10)
  return (ANALYTICS_RANGES as readonly number[]).includes(parsed)
    ? (parsed as AnalyticsRange)
    : 30
}

export function getSiteTimeZone(): string {
  if (cachedTimeZone) return cachedTimeZone
  const configured = process.env.SITE_TIMEZONE?.trim()
  const candidate = configured || DEFAULT_TIME_ZONE
  try {
    new Intl.DateTimeFormat("en", { timeZone: candidate })
    cachedTimeZone = candidate
  } catch {
    cachedTimeZone = DEFAULT_TIME_ZONE
  }
  return cachedTimeZone
}

/** Calendar-date key (YYYY-MM-DD) for `date` in the site timezone. */
export function getDateKey(
  date: Date = new Date(),
  timeZone: string = getSiteTimeZone()
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return `${values.year}-${values.month}-${values.day}`
}

/** Stored `@db.Date` value: UTC midnight of the calendar date. */
export function dateKeyToDbDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`)
}

function addDaysToKey(key: string, deltaDays: number): string {
  const [year, month, day] = key.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + deltaDays))
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, "0")
  const d = String(date.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function getLastDateKeys(
  days: number,
  now: Date = new Date(),
  timeZone: string = getSiteTimeZone()
): string[] {
  const today = getDateKey(now, timeZone)
  return Array.from({ length: days }, (_, i) =>
    addDaysToKey(today, i - (days - 1))
  )
}

async function fetchDailyViews(
  range: AnalyticsRange,
  postId?: string,
  companyId?: string
): Promise<DailyViewsResult> {
  const timeZone = getSiteTimeZone()
  const keys = getLastDateKeys(range, new Date(), timeZone)
  const rows = await prisma.postDailyStat.groupBy({
    by: ["date"],
    where: {
      date: { gte: dateKeyToDbDate(keys[0]) },
      ...(postId ? { postId } : {}),
      ...(companyId ? { post: { companyId } } : {}),
    },
    _sum: { views: true, uniqueViews: true },
    orderBy: { date: "asc" },
  })

  const byKey = new Map(
    rows.map((row) => [
      row.date.toISOString().slice(0, 10),
      {
        views: row._sum.views ?? 0,
        uniqueViews: row._sum.uniqueViews ?? 0,
      },
    ])
  )
  const days = keys.map((date) => ({
    date,
    views: byKey.get(date)?.views ?? 0,
    uniqueViews: byKey.get(date)?.uniqueViews ?? 0,
  }))

  return {
    range,
    timeZone,
    days,
    totalViews: days.reduce((sum, day) => sum + day.views, 0),
    totalUniqueViews: days.reduce((sum, day) => sum + day.uniqueViews, 0),
  }
}

export function getSiteDailyViews(range: AnalyticsRange, companyId?: string) {
  return fetchDailyViews(range, undefined, companyId)
}

export function getPostDailyViews(postId: string, range: AnalyticsRange) {
  return fetchDailyViews(range, postId)
}
