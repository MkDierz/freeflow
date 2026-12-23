"use client"

import { FieldCombobox } from "@/components/shared/field-combobox"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function ShopFilters({
  query,
  type,
}: {
  query: string
  type: string
}) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Search
        <Input
          name="query"
          defaultValue={query}
          placeholder="Search offerings…"
          className="h-9 w-64"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Type
        <FieldCombobox
          name="type"
          defaultValue={type}
          options={[
            { value: "all", label: "All types" },
            { value: "PRODUCT", label: "Products" },
            { value: "SERVICE", label: "Services" },
            { value: "BUNDLE", label: "Bundles" },
          ]}
          className="h-9 w-44"
        />
      </label>
      <Button type="submit" variant="outline">
        Search
      </Button>
    </form>
  )
}
