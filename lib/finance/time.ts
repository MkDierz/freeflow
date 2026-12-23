import { getSiteTimeZone } from "@/lib/analytics/views"

/**
 * Wall-clock <-> instant helpers in SITE_TIMEZONE.
 *
 * Transaction `occurredAt` values picked in a `<input type="datetime-local">`
 * are interpreted as SITE_TIMEZONE wall time, stored as UTC instants, and
 * rendered back in SITE_TIMEZONE — so the time a user picks is the time they
 * see again, regardless of the server's own timezone.
 */

type ZonedParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

function partsInTimeZone(date: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour) % 24,
    minute: Number(values.minute),
    second: Number(values.second),
  }
}

/** Offset (ms) of `timeZone` east of UTC at the given instant. */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const p = partsInTimeZone(date, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

/** Interpret wall-clock parts in `timeZone` as a UTC instant. */
function zonedToUtc(parts: ZonedParts, timeZone: string): Date {
  const guess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  )
  const offset = timeZoneOffsetMs(new Date(guess), timeZone)
  return new Date(guess - offset)
}

function isValidCalendarDate(year: number, month: number, day: number) {
  const probe = new Date(Date.UTC(year, month - 1, day))
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  )
}

const DATE_TIME_LOCAL_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/

/** `YYYY-MM-DDTHH:mm[:ss]` wall time in SITE_TIMEZONE -> instant, or null. */
export function parseDateTimeLocal(value: string): Date | null {
  const match = DATE_TIME_LOCAL_PATTERN.exec(value.trim())
  if (!match) return null
  const [, y, mo, d, h, mi, s] = match
  const parts: ZonedParts = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: Number(h),
    minute: Number(mi),
    second: s ? Number(s) : 0,
  }
  if (
    parts.hour > 23 ||
    parts.minute > 59 ||
    parts.second > 59 ||
    !isValidCalendarDate(parts.year, parts.month, parts.day)
  ) {
    return null
  }
  return zonedToUtc(parts, getSiteTimeZone())
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** `YYYY-MM-DD` -> start of that calendar day in SITE_TIMEZONE, or null. */
export function parseDateKeyStart(value: string): Date | null {
  const match = DATE_KEY_PATTERN.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!isValidCalendarDate(year, month, day)) return null
  return zonedToUtc(
    { year, month, day, hour: 0, minute: 0, second: 0 },
    getSiteTimeZone()
  )
}

function addDaysToKey(key: string, deltaDays: number): string {
  const [year, month, day] = key.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + deltaDays))
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, "0")
  const d = String(date.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/** Exclusive end instant for an inclusive `dateTo` filter value. */
export function parseDateKeyEndExclusive(value: string): Date | null {
  if (!DATE_KEY_PATTERN.test(value.trim())) return null
  return parseDateKeyStart(addDaysToKey(value.trim(), 1))
}

function pad2(n: number) {
  return String(n).padStart(2, "0")
}

/** Instant -> `YYYY-MM-DDTHH:mm` value for `<input type="datetime-local">`. */
export function formatInstantForInput(
  date: Date,
  timeZone: string = getSiteTimeZone()
): string {
  const p = partsInTimeZone(date, timeZone)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`
}

/** Current SITE_TIMEZONE wall time as a datetime-local input value. */
export function nowForInput(): string {
  return formatInstantForInput(new Date())
}

export function formatDateTimeInSiteTimeZone(
  value: Date | string,
  timeZone: string = getSiteTimeZone()
): string {
  const date = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

export function formatDateInSiteTimeZone(
  value: Date | string,
  timeZone: string = getSiteTimeZone()
): string {
  const date = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", {
    timeZone,
    dateStyle: "medium",
  }).format(date)
}

/** [start, nextMonthStart) instants for the current SITE_TIMEZONE month. */
export function getCurrentMonthRange(now: Date = new Date()): {
  from: Date
  to: Date
} {
  const timeZone = getSiteTimeZone()
  const p = partsInTimeZone(now, timeZone)
  const from = zonedToUtc(
    { year: p.year, month: p.month, day: 1, hour: 0, minute: 0, second: 0 },
    timeZone
  )
  const next =
    p.month === 12
      ? { year: p.year + 1, month: 1 }
      : { year: p.year, month: p.month + 1 }
  const to = zonedToUtc(
    {
      year: next.year,
      month: next.month,
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
    },
    timeZone
  )
  return { from, to }
}
