"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Loader2Icon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Input } from "@/components/ui/input"
import type { PublicPostTag } from "@/lib/posts/public"

export function PublicPostFilters({
  tagOptions,
}: {
  tagOptions: PublicPostTag[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  const appliedQuery = searchParams.get("query") ?? ""
  const [draftQuery, setDraftQuery] = useState(appliedQuery)
  const [isDebouncing, setIsDebouncing] = useState(false)
  const committedQueryRef = useRef(appliedQuery)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const selectedTags = [
    ...new Set(
      [...searchParams.getAll("tag"), ...searchParams.getAll("tags")]
        .flatMap((value) => value.split(","))
        .map((value) => value.trim())
        .filter(Boolean)
    ),
  ]
  const tagLabels = new Map(tagOptions.map((tag) => [tag.slug, tag.name]))
  const hasFilters = Boolean(appliedQuery.trim()) || selectedTags.length > 0

  // Sync the draft from the URL when it changes externally (clear,
  // shared links, back/forward) — never while this field is focused.
  useEffect(() => {
    if (
      appliedQuery !== committedQueryRef.current &&
      document.activeElement !== searchInputRef.current
    ) {
      committedQueryRef.current = appliedQuery
      setDraftQuery(appliedQuery)
    }
  }, [appliedQuery])

  function navigate(
    mutate: (params: URLSearchParams) => void,
    options: { replace?: boolean } = {}
  ) {
    const params = new URLSearchParams(searchParams.toString())
    mutate(params)
    params.delete("page")
    const queryString = params.toString()
    const href = queryString ? `${pathname}?${queryString}` : pathname
    startTransition(() => {
      if (options.replace) router.replace(href, { scroll: false })
      else router.push(href, { scroll: false })
    })
  }

  // Debounce search commits so typing doesn't fire a server round-trip
  // per keystroke.
  useEffect(() => {
    if (draftQuery === committedQueryRef.current) {
      setIsDebouncing(false)
      return
    }
    setIsDebouncing(true)
    const timeout = setTimeout(() => {
      committedQueryRef.current = draftQuery
      navigate(
        (params) => {
          if (draftQuery) params.set("query", draftQuery)
          else params.delete("query")
        },
        { replace: true }
      )
      setIsDebouncing(false)
    }, 300)
    return () => clearTimeout(timeout)
    // navigate reads the latest searchParams via closure at commit time
    // through the timeout; re-running on draft changes only is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftQuery])

  function clearSearch() {
    committedQueryRef.current = ""
    setDraftQuery("")
    setIsDebouncing(false)
    navigate((params) => params.delete("query"), { replace: true })
  }

  function setTags(next: string[]) {
    navigate((params) => {
      params.delete("tag")
      params.delete("tags")
      for (const slug of next) params.append("tag", slug)
    })
  }

  function toggleTag(slug: string, checked: boolean) {
    setTags(
      checked
        ? [...new Set([...selectedTags, slug])]
        : selectedTags.filter((item) => item !== slug)
    )
  }

  function clearFilters() {
    committedQueryRef.current = ""
    setDraftQuery("")
    navigate((params) => {
      params.delete("query")
      params.delete("tag")
      params.delete("tags")
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Combobox<string, true, { value: string; label: string }>
          multiple
          items={tagOptions.map((tag) => ({
            value: tag.slug,
            label: tag.name,
          }))}
          value={selectedTags}
          onValueChange={setTags}
          itemToStringLabel={(value) => tagLabels.get(value) ?? value}
          filter={(item, query) =>
            item.label.toLowerCase().includes(query.trim().toLowerCase())
          }
        >
          <ComboboxChips className="h-9 max-w-xs min-w-44">
            <ComboboxChipsInput
              placeholder="Filter by tags…"
              aria-label="Filter by tags"
              disabled={isPending}
            />
            {selectedTags.map((slug) => (
              <ComboboxChip key={slug}>
                {tagLabels.get(slug) ?? slug}
              </ComboboxChip>
            ))}
          </ComboboxChips>
          <ComboboxContent>
            <ComboboxEmpty>No tags found.</ComboboxEmpty>
            <ComboboxList>
              {(item: { value: string; label: string }) => (
                <ComboboxItem key={item.value} value={item.value}>
                  {item.label}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>

        <form
          className="ml-auto min-w-0 flex-1 sm:max-w-64"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="relative w-full">
            <Input
              ref={searchInputRef}
              id="post-search"
              name="query"
              type="search"
              value={draftQuery}
              placeholder="Search posts…"
              maxLength={120}
              autoComplete="off"
              aria-label="Search posts"
              className="h-9 w-full pr-9"
              onChange={(event) => setDraftQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault()
                  clearSearch()
                }
              }}
            />
            {isDebouncing || isPending ? (
              <Loader2Icon
                aria-hidden="true"
                className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
              />
            ) : draftQuery ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2"
                onClick={clearSearch}
              >
                <XIcon aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </form>
      </div>

      {selectedTags.length ? (
        <div className="flex flex-wrap items-center gap-2">
          {selectedTags.map((slug) => (
            <span
              key={slug}
              className="flex h-9 items-center gap-1 rounded-full bg-secondary pr-1 pl-2.5 text-xs font-medium"
            >
              {tagLabels.get(slug) ?? slug}
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Remove tag ${tagLabels.get(slug) ?? slug} filter`}
                onClick={() => toggleTag(slug, false)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </span>
          ))}

          {hasFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              onClick={clearFilters}
              disabled={isPending}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
