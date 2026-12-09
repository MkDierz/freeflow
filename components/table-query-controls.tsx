"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  ChevronDownIcon,
  ListFilterIcon,
  Loader2Icon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  buildTableHref,
  clearQueryParams,
  readMultiParam,
  type TableQueryChanges,
  type RawSearchParams,
} from "@/lib/table-query"

type TableFilterOption = { label: string; value: string }

export type TableFilterField =
  | {
      type: "search"
      name: string
      label: string
      placeholder?: string
    }
  | {
      type: "select"
      name: string
      label: string
      options: readonly TableFilterOption[]
      defaultValue?: string
    }
  | {
      type: "multiselect"
      name: string
      label: string
      options: readonly TableFilterOption[]
    }

const SEARCH_DEBOUNCE_MS = 300

function currentQueryParams(searchParams: ReturnType<typeof useSearchParams>) {
  return new URLSearchParams(searchParams.toString())
}

function useTableQuery() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  // Mirror of the latest params, updated synchronously on every change so
  // rapid successive filter updates compose instead of clobbering each
  // other with a stale searchParams snapshot.
  const pendingParamsRef = useRef<URLSearchParams>(
    new URLSearchParams(searchParams.toString())
  )
  const initiatedHrefRef = useRef<string | null>(null)
  const searchString = searchParams.toString()

  useEffect(() => {
    pendingParamsRef.current = new URLSearchParams(searchString)
  }, [searchString])

  function syncPendingParams(href: string) {
    const queryIndex = href.indexOf("?")
    pendingParamsRef.current = new URLSearchParams(
      queryIndex >= 0 ? href.slice(queryIndex + 1) : ""
    )
    initiatedHrefRef.current = href
  }

  function navigate(href: string, replace: boolean, scroll: boolean) {
    syncPendingParams(href)
    startTransition(() => {
      if (replace) router.replace(href, { scroll })
      else router.push(href, { scroll })
    })
  }

  function updateQuery(
    changes: TableQueryChanges,
    options: {
      resetPage?: boolean
      resetParams?: readonly string[]
      replace?: boolean
      scroll?: boolean
    } = {}
  ) {
    const href = buildTableHref(pathname, pendingParamsRef.current, changes, {
      resetPage: options.resetPage,
      resetParams: options.resetParams,
    })
    navigate(href, options.replace ?? true, options.scroll ?? false)
    return href
  }

  function resetQuery(
    keys: readonly string[],
    changes: TableQueryChanges = {},
    options: { replace?: boolean; scroll?: boolean } = {}
  ) {
    const href = clearQueryParams(
      pathname,
      pendingParamsRef.current,
      keys,
      changes,
      { resetPage: true }
    )
    navigate(href, options.replace ?? true, options.scroll ?? false)
    return href
  }

  return {
    isPending,
    pathname,
    searchParams,
    updateQuery,
    resetQuery,
    initiatedHrefRef,
  }
}

function fieldHasAppliedValue(
  field: TableFilterField,
  searchParams: {
    get(name: string): string | null
    getAll?: (name: string) => string[]
  }
) {
  if (field.type === "multiselect") {
    return readMultiParam(searchParams, field.name).length > 0
  }
  const value = searchParams.get(field.name)
  if (!value?.trim()) return false
  if (field.type === "search") return true
  return value !== (field.defaultValue ?? "")
}

function SearchFilterInput({
  id,
  placeholder,
  appliedValue,
  onApply,
  isPending,
  standalone = false,
}: {
  id: string
  placeholder?: string
  appliedValue: string
  onApply: (value: string | null) => void
  isPending: boolean
  /** Rendered as the always-visible toolbar search instead of a pill. */
  standalone?: boolean
}) {
  const [draft, setDraft] = useState(appliedValue)
  const [isDebouncing, setIsDebouncing] = useState(false)
  const committedRef = useRef(appliedValue)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const onApplyRef = useRef(onApply)
  useEffect(() => {
    onApplyRef.current = onApply
  })

  // Sync from the URL when it changes externally (back/forward, clear,
  // shared links) — but never while the user is typing in this field.
  useEffect(() => {
    if (
      appliedValue !== committedRef.current &&
      document.activeElement !== inputRef.current
    ) {
      committedRef.current = appliedValue
      setDraft(appliedValue)
    }
  }, [appliedValue])

  useEffect(() => {
    if (draft === committedRef.current) {
      setIsDebouncing(false)
      return
    }
    setIsDebouncing(true)
    const timeout = setTimeout(() => {
      committedRef.current = draft
      onApplyRef.current(draft || null)
      setIsDebouncing(false)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timeout)
  }, [draft])

  function clear() {
    committedRef.current = ""
    setDraft("")
    setIsDebouncing(false)
    onApplyRef.current(null)
  }

  const showSpinner = isDebouncing || isPending

  return (
    <div
      className={
        standalone ? "relative w-full" : "relative w-32 max-w-full sm:w-36"
      }
    >
      <Input
        ref={inputRef}
        id={id}
        name={id}
        type="search"
        value={draft}
        placeholder={placeholder}
        maxLength={120}
        autoComplete="off"
        className={
          standalone
            ? "h-8 w-full pr-9 text-sm"
            : "h-7 w-full py-0 pr-7 pl-2 text-xs"
        }
        onChange={(event) => setDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault()
            clear()
          }
        }}
      />
      {showSpinner ? (
        <Loader2Icon
          aria-hidden="true"
          className="absolute top-1/2 right-2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground"
        />
      ) : draft ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Clear search"
          className="absolute top-1/2 right-1 -translate-y-1/2"
          onClick={clear}
        >
          <XIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  )
}

function MultiselectFilterControl({
  field,
  selectedValues,
  onChange,
}: {
  field: Extract<TableFilterField, { type: "multiselect" }>
  selectedValues: readonly string[]
  onChange: (next: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const labelByValue = new Map(
    field.options.map((option) => [option.value, option.label])
  )
  const summary =
    selectedValues.length === 0
      ? "Any"
      : selectedValues.length === 1
        ? (labelByValue.get(selectedValues[0]) ?? selectedValues[0])
        : `${selectedValues.length} selected`
  const normalizedQuery = query.trim().toLowerCase()
  const visibleOptions =
    normalizedQuery && field.options.length > 8
      ? field.options.filter((option) =>
          option.label.toLowerCase().includes(normalizedQuery)
        )
      : field.options

  function toggle(value: string, checked: boolean) {
    onChange(
      checked
        ? [...new Set([...selectedValues, value])]
        : selectedValues.filter((item) => item !== value)
    )
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 max-w-40 px-2 text-xs font-normal"
          />
        }
      >
        <span className="truncate">{summary}</span>
        <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-0">
        {field.options.length > 8 ? (
          <div className="border-b p-1.5">
            <Input
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Filter options…"
              aria-label="Filter options"
              className="h-8"
            />
          </div>
        ) : null}
        <div className="max-h-72 overflow-y-auto p-1">
          {visibleOptions.map((option) => {
            const optionId = `${field.name}-${option.value}`
            return (
              <label
                key={option.value}
                htmlFor={optionId}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
              >
                <Checkbox
                  id={optionId}
                  checked={selectedValues.includes(option.value)}
                  onCheckedChange={(checked) =>
                    toggle(option.value, checked === true)
                  }
                />
                <span className="truncate">{option.label}</span>
              </label>
            )
          })}
          {visibleOptions.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">
              No options match
            </p>
          ) : null}
        </div>
        {selectedValues.length > 0 ? (
          <div className="border-t p-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-full"
              onClick={() => onChange([])}
            >
              Clear selection
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

export function TableFilters({
  fields,
  resetParams = [],
  className,
}: {
  fields: readonly TableFilterField[]
  resetParams?: readonly string[]
  className?: string
}) {
  const {
    searchParams,
    updateQuery,
    resetQuery,
    isPending,
    pathname,
    initiatedHrefRef,
  } = useTableQuery()
  const [revealedFieldNames, setRevealedFieldNames] = useState<string[]>([])
  const filterKeys = [...fields.map((field) => field.name), ...resetParams]
  const applyButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousHrefRef = useRef<string | null>(null)

  // When the URL changes for reasons other than this component's own
  // navigations (back/forward, links elsewhere), drop local reveal state
  // so pills and dropdown checkboxes reflect the URL again.
  useEffect(() => {
    const queryString = searchParams.toString()
    const href = queryString ? `${pathname}?${queryString}` : pathname
    if (previousHrefRef.current === null) {
      previousHrefRef.current = href
      return
    }
    if (previousHrefRef.current === href) return
    previousHrefRef.current = href
    if (initiatedHrefRef.current !== href) {
      setRevealedFieldNames([])
    }
  }, [pathname, searchParams, initiatedHrefRef])

  // Search is always visible, pinned to the right of the toolbar row;
  // the Apply Filter dropdown only reveals the remaining picker fields,
  // whose pills render on their own row below.
  const searchField = fields.find(
    (field): field is Extract<TableFilterField, { type: "search" }> =>
      field.type === "search"
  )
  const pickerFields = fields.filter((field) => field.type !== "search")
  const shownFields = pickerFields.filter(
    (field) =>
      revealedFieldNames.includes(field.name) ||
      fieldHasAppliedValue(field, searchParams)
  )
  const activeCount = pickerFields.filter((field) =>
    fieldHasAppliedValue(field, searchParams)
  ).length
  const hasResetParams = resetParams.some((key) =>
    Boolean(searchParams.get(key))
  )
  const hasFilters = shownFields.length > 0 || hasResetParams

  function revealField(fieldName: string) {
    setRevealedFieldNames((current) =>
      current.includes(fieldName) ? current : [...current, fieldName]
    )
  }

  function removeField(field: TableFilterField) {
    setRevealedFieldNames((current) =>
      current.filter((name) => name !== field.name)
    )
    resetQuery([field.name], { page: 1 })
    requestAnimationFrame(() => applyButtonRef.current?.focus())
  }

  function clearFilters() {
    setRevealedFieldNames([])
    resetQuery(filterKeys, { page: 1 })
  }

  function renderFieldControl(field: TableFilterField) {
    if (field.type === "search") {
      return (
        <SearchFilterInput
          id={field.name}
          placeholder={field.placeholder}
          appliedValue={searchParams.get(field.name) ?? ""}
          isPending={isPending}
          onApply={(value) => updateQuery({ [field.name]: value })}
        />
      )
    }

    if (field.type === "multiselect") {
      return (
        <MultiselectFilterControl
          field={field}
          selectedValues={readMultiParam(searchParams, field.name)}
          onChange={(next) => updateQuery({ [field.name]: next })}
        />
      )
    }

    const value = searchParams.get(field.name)
    const selectedValue = value ?? field.defaultValue ?? ""
    const items = field.options.map((option) => ({
      label: option.label,
      value: option.value,
    }))

    return (
      <Select
        items={items}
        value={selectedValue}
        onValueChange={(nextValue) => {
          if (nextValue === null) return
          updateQuery({ [field.name]: nextValue })
        }}
      >
        <SelectTrigger
          id={field.name}
          className="w-32 max-w-full sm:w-36"
          size="sm"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {field.options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    )
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex min-h-8 items-center gap-2">
        {pickerFields.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={applyButtonRef}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                />
              }
            >
              {isPending ? (
                <Loader2Icon
                  aria-hidden="true"
                  data-icon="inline-start"
                  className="animate-spin"
                />
              ) : (
                <ListFilterIcon aria-hidden="true" data-icon="inline-start" />
              )}
              Apply Filter
              {activeCount > 0 ? (
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                  {activeCount}
                </Badge>
              ) : null}
              <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuGroup>
                {pickerFields.map((field) => (
                  <DropdownMenuCheckboxItem
                    key={field.name}
                    closeOnClick={false}
                    checked={shownFields.some(
                      (shownField) => shownField.name === field.name
                    )}
                    onCheckedChange={(checked) => {
                      if (checked) revealField(field.name)
                      else removeField(field)
                    }}
                  >
                    {field.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        {searchField ? (
          <div className="ml-auto min-w-0 flex-1 sm:max-w-64">
            <SearchFilterInput
              id={searchField.name}
              placeholder={searchField.placeholder}
              appliedValue={searchParams.get(searchField.name) ?? ""}
              isPending={isPending}
              standalone
              onApply={(value) => updateQuery({ [searchField.name]: value })}
            />
          </div>
        ) : null}
      </div>

      {hasFilters ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            onClick={clearFilters}
            disabled={isPending}
          >
            Clear filter
          </Button>

          {shownFields.map((field) => (
            <Field
              key={field.name}
              orientation="horizontal"
              className="h-8 w-fit max-w-full min-w-0 flex-row items-center gap-1 rounded-lg px-1.5 py-0"
            >
              <FieldLabel
                htmlFor={field.name}
                className="flex-none shrink-0 text-xs text-muted-foreground"
              >
                {field.label}
              </FieldLabel>
              {renderFieldControl(field)}
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Remove ${field.label} filter`}
                onClick={() => removeField(field)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </Field>
          ))}
        </div>
      ) : null}
      {isPending ? (
        <span role="status" className="sr-only">
          Updating results
        </span>
      ) : null}
    </div>
  )
}

export function TableFiltersSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex h-8 items-center justify-between gap-2", className)}
    >
      <div className="h-8 w-36 rounded-md bg-muted/50" />
      <div className="h-8 w-44 rounded-md bg-muted/50 sm:w-64" />
    </div>
  )
}

export function PageSizeSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("h-9 w-44 max-w-full rounded-md bg-muted/50", className)}
    />
  )
}

export function PageSizeSelect({
  pageSize,
  pageSizeOptions,
  basePath,
  currentParams,
  className,
}: {
  pageSize: number
  pageSizeOptions: readonly number[]
  basePath: string
  currentParams: URLSearchParams | RawSearchParams
  className?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const items = pageSizeOptions.map((option) => ({
    label: `${option}`,
    value: `${option}`,
  }))

  function updatePageSize(value: string | null) {
    if (value === null) return
    const nextPageSize = Number(value)
    if (!pageSizeOptions.includes(nextPageSize)) return
    const liveParams = currentQueryParams(searchParams)
    const href = buildTableHref(
      basePath,
      liveParams ?? currentParams,
      { pageSize: nextPageSize, page: 1 },
      { resetPage: false }
    )
    startTransition(() => router.replace(href, { scroll: false }))
  }

  return (
    <Field orientation="horizontal" className={className ?? "w-auto"}>
      <FieldLabel htmlFor="pageSize">Rows per page</FieldLabel>
      <Select
        items={items}
        value={`${pageSize}`}
        onValueChange={updatePageSize}
      >
        <SelectTrigger id="pageSize" className="w-20" size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start">
          <SelectGroup>
            {pageSizeOptions.map((option) => (
              <SelectItem key={option} value={`${option}`}>
                {option}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {isPending ? <span className="sr-only">Updating table</span> : null}
    </Field>
  )
}
