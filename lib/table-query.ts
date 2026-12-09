export type RawSearchParams = Record<string, string | string[] | undefined>

export type SortDirection = "asc" | "desc"

type QueryParamValue =
  string | number | boolean | readonly string[] | null | undefined

export type TableQueryChanges = Record<string, QueryParamValue>

function firstParam(
  params: RawSearchParams | URLSearchParams | undefined,
  key: string
): string | undefined {
  if (!params) return undefined
  if (params instanceof URLSearchParams) return params.get(key) ?? undefined
  const value = params[key]
  if (Array.isArray(value)) return value[0]
  return value
}

type MultiParamSource =
  | RawSearchParams
  | URLSearchParams
  | {
      getAll?: (key: string) => string[]
      get?: (key: string) => string | null
    }

/** All values for a repeated param, tolerating comma-separated values. */
function allParamValues(
  params: MultiParamSource | undefined,
  key: string
): string[] {
  if (!params) return []
  if (typeof params.getAll === "function") return params.getAll(key)
  if (params instanceof URLSearchParams) return params.getAll(key)
  const value = (params as RawSearchParams)[key]
  if (Array.isArray(value)) return value
  return value ? [value] : []
}

/**
 * Reads a repeated param (e.g. ?tag=a&tag=b) as a deduped list, also
 * accepting comma-separated values (?tag=a,b).
 */
export function readMultiParam(
  params: MultiParamSource | undefined,
  key: string,
  options: { maxLength?: number; maxValues?: number } = {}
): string[] {
  const maxLength = options.maxLength ?? 120
  const maxValues = options.maxValues ?? 50
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of allParamValues(params, key)) {
    for (const part of raw.split(",")) {
      const value = part.trim().slice(0, maxLength)
      if (!value || seen.has(value)) continue
      seen.add(value)
      result.push(value)
      if (result.length >= maxValues) return result
    }
  }
  return result
}

export function readString(
  params: RawSearchParams | URLSearchParams | undefined,
  key: string,
  fallback = "",
  maxLength = 120
): string {
  const value = firstParam(params, key)?.trim() ?? fallback
  return value.slice(0, maxLength)
}

export function readPositiveInteger(
  params: RawSearchParams | URLSearchParams | undefined,
  key: string,
  fallback: number,
  min = 1,
  max = Number.MAX_SAFE_INTEGER
): number {
  const raw = firstParam(params, key)
  if (!raw) return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < min) return fallback
  return Math.min(value, max)
}

export function readEnum<T extends string>(
  params: RawSearchParams | URLSearchParams | undefined,
  key: string,
  allowed: readonly T[],
  fallback: T
): T {
  const value = firstParam(params, key)
  return allowed.includes(value as T) ? (value as T) : fallback
}

export function readSortDirection(
  params: RawSearchParams | URLSearchParams | undefined,
  key = "dir",
  fallback: SortDirection = "asc"
): SortDirection {
  return readEnum(params, key, ["asc", "desc"] as const, fallback)
}

export function readPageSize(
  params: RawSearchParams | URLSearchParams | undefined,
  key = "pageSize",
  fallback = 10,
  options: readonly number[] = [10, 20, 50, 100]
): number {
  const raw = firstParam(params, key)
  if (!raw) return fallback
  const value = Number(raw)
  return options.includes(value) ? value : fallback
}

export function toURLSearchParams(
  params: RawSearchParams | URLSearchParams | undefined
): URLSearchParams {
  if (params instanceof URLSearchParams) {
    return new URLSearchParams(params.toString())
  }

  const result = new URLSearchParams()
  if (!params) return result

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const item of value) result.append(key, item)
    } else {
      result.append(key, value)
    }
  }
  return result
}

export function buildTableHref(
  basePath: string,
  currentParams: RawSearchParams | URLSearchParams | undefined,
  changes: TableQueryChanges = {},
  options: { resetPage?: boolean; resetParams?: readonly string[] } = {}
): string {
  const params = toURLSearchParams(currentParams)

  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) continue
    if (value === null) params.delete(key)
    else if (Array.isArray(value)) {
      params.delete(key)
      for (const item of value) params.append(key, String(item))
    } else params.set(key, String(value))
  }

  for (const key of options.resetParams ?? []) params.delete(key)
  if (options.resetPage !== false && !("page" in changes))
    params.set("page", "1")

  const queryString = params.toString()
  return queryString ? `${basePath}?${queryString}` : basePath
}

export function clearQueryParams(
  basePath: string,
  currentParams: RawSearchParams | URLSearchParams | undefined,
  keys: readonly string[],
  changes: TableQueryChanges = {},
  options: { resetPage?: boolean } = {}
): string {
  const params = toURLSearchParams(currentParams)
  for (const key of keys) params.delete(key)
  return buildTableHref(
    basePath,
    params,
    { page: options.resetPage === false ? undefined : 1, ...changes },
    { resetPage: false }
  )
}

export function buildPageHref(
  basePath: string,
  currentParams: RawSearchParams | URLSearchParams | undefined,
  page: number
): string {
  return buildTableHref(basePath, currentParams, { page }, { resetPage: false })
}

export function buildSortHref(
  basePath: string,
  currentParams: RawSearchParams | URLSearchParams | undefined,
  sortKey: string,
  currentSort: string,
  currentDirection: SortDirection
): string {
  const active = currentSort === sortKey
  const nextDirection: SortDirection =
    active && currentDirection === "asc" ? "desc" : "asc"

  return buildTableHref(
    basePath,
    currentParams,
    { sort: sortKey, dir: nextDirection, page: 1 },
    { resetPage: false }
  )
}
