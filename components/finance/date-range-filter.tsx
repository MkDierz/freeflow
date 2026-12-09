"use client"

import { useTransition } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { buildTableHref } from "@/lib/table-query"

export function DateRangeFilter() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [, startTransition] = useTransition()

  const from = searchParams.get("from") ?? ""
  const to = searchParams.get("to") ?? ""

  function update(key: "from" | "to", value: string) {
    const params = new URLSearchParams(searchParams.toString())
    const href = buildTableHref(
      pathname,
      params,
      {
        [key]: value || null,
        page: 1,
      },
      { resetPage: false }
    )
    startTransition(() => router.replace(href, { scroll: false }))
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field className="w-auto">
        <FieldLabel htmlFor="dateFrom">From</FieldLabel>
        <Input
          id="dateFrom"
          type="date"
          value={from}
          onChange={(event) => update("from", event.currentTarget.value)}
          className="w-40"
        />
      </Field>
      <Field className="w-auto">
        <FieldLabel htmlFor="dateTo">To</FieldLabel>
        <Input
          id="dateTo"
          type="date"
          value={to}
          onChange={(event) => update("to", event.currentTarget.value)}
          className="w-40"
        />
      </Field>
      {from || to ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            const href = buildTableHref(
              pathname,
              new URLSearchParams(searchParams.toString()),
              { from: null, to: null, page: 1 },
              { resetPage: false }
            )
            startTransition(() => router.replace(href, { scroll: false }))
          }}
        >
          <XIcon aria-hidden="true" data-icon="inline-start" />
          Clear dates
        </Button>
      ) : null}
    </div>
  )
}
