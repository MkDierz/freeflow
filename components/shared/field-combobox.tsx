"use client"

import * as React from "react"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { cn } from "@/lib/utils"

export type ComboboxOption = {
  value: string
  label: string
  description?: string
  disabled?: boolean
}

/**
 * Select-like picker built on shadcn/Base UI Combobox. Always searchable,
 * with option labels displayed for arbitrary values. The canonical value is
 * also exposed as a hidden form field so FormData server actions need no changes.
 */
export function FieldCombobox({
  name,
  id,
  value,
  defaultValue,
  onChange,
  options,
  placeholder = "Select…",
  disabled,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  className,
}: {
  name?: string
  id?: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  options: readonly ComboboxOption[]
  placeholder?: string
  disabled?: boolean
  "aria-label"?: string
  "aria-invalid"?: boolean | "true" | "false"
  className?: string
}) {
  const isControlled = value !== undefined
  const [internal, setInternal] = React.useState(defaultValue ?? "")
  const current = isControlled ? value : internal

  function handleChange(next: string | null) {
    const normalized = next ?? ""
    if (!isControlled) setInternal(normalized)
    onChange?.(normalized)
  }

  return (
    <Combobox<string, false, ComboboxOption>
      items={options}
      value={current}
      onValueChange={handleChange}
      disabled={disabled}
      autoHighlight
      itemToStringLabel={(itemValue: string) =>
        options.find((option) => option.value === itemValue)?.label ?? ""
      }
      filter={(item, query) => {
        const needle = query.trim().toLowerCase()
        if (!needle) return true
        return (
          item.label.toLowerCase().includes(needle) ||
          (item.description?.toLowerCase().includes(needle) ?? false)
        )
      }}
    >
      <ComboboxInput
        id={id}
        aria-label={ariaLabel}
        placeholder={current ? undefined : placeholder}
        aria-invalid={ariaInvalid}
        disabled={disabled}
        autoComplete="off"
        className={cn("w-full", className)}
      />
      <ComboboxContent>
        <ComboboxEmpty>No results found.</ComboboxEmpty>
        <ComboboxList>
          {(option: ComboboxOption) => (
            <ComboboxItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.description ? (
                <span className="truncate text-xs text-muted-foreground">
                  {option.description}
                </span>
              ) : null}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
      {name ? (
        <input type="hidden" name={name} value={current} disabled={disabled} />
      ) : null}
    </Combobox>
  )
}
