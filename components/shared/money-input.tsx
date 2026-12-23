"use client"

import * as React from "react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { formatMoneyInput, parseMoneyInput } from "@/lib/finance/money"
import { cn } from "@/lib/utils"

/**
 * Formatted money entry with a currency symbol prefix and thousands
 * separators (`100,000`). The parent holds the canonical raw decimal
 * string, which is also emitted as a hidden form field for FormData actions.
 */
export function MoneyInput({
  id,
  name,
  value,
  onChange,
  decimalPlaces = 0,
  symbol,
  placeholder,
  disabled,
  "aria-invalid": ariaInvalid,
  className,
}: {
  id?: string
  name?: string
  value: string
  onChange: (raw: string) => void
  decimalPlaces?: number
  symbol?: string
  placeholder?: string
  disabled?: boolean
  "aria-invalid"?: boolean | "true" | "false"
  className?: string
}) {
  const [display, setDisplay] = React.useState(() =>
    formatMoneyInput(value, decimalPlaces)
  )
  const lastScale = React.useRef(decimalPlaces)

  React.useEffect(() => {
    if (
      decimalPlaces !== lastScale.current ||
      parseMoneyInput(display) !== value
    ) {
      setDisplay(formatMoneyInput(value, decimalPlaces))
      lastScale.current = decimalPlaces
    }
  }, [value, decimalPlaces, display])

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const caret = input.selectionStart ?? input.value.length
    const significantBefore = input.value
      .slice(0, caret)
      .replace(/[^\d.]/g, "").length
    const raw = parseMoneyInput(input.value)
    const nextDisplay = formatMoneyInput(raw, decimalPlaces)
    setDisplay(nextDisplay)
    onChange(raw)

    let nextCaret = nextDisplay.length
    if (significantBefore > 0) {
      let seen = 0
      for (let i = 0; i < nextDisplay.length; i++) {
        if (/[\d.]/.test(nextDisplay[i])) seen++
        if (seen === significantBefore) {
          nextCaret = i + 1
          break
        }
      }
    } else {
      nextCaret = 0
    }
    requestAnimationFrame(() => {
      if (document.activeElement === input) {
        input.setSelectionRange(nextCaret, nextCaret)
      }
    })
  }

  function handleBlur() {
    const cleaned = value.replace(/\.$/, "")
    if (cleaned !== value) onChange(cleaned)
    setDisplay(formatMoneyInput(cleaned, decimalPlaces))
  }

  return (
    <>
      <InputGroup className={cn("w-full", className)}>
        {symbol ? (
          <InputGroupAddon align="inline-start">
            <InputGroupText>{symbol}</InputGroupText>
          </InputGroupAddon>
        ) : null}
        <InputGroupInput
          id={id}
          value={display}
          onChange={handleChange}
          onBlur={handleBlur}
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          aria-invalid={ariaInvalid}
          placeholder={placeholder}
        />
      </InputGroup>
      {name ? (
        <input type="hidden" name={name} value={value} disabled={disabled} />
      ) : null}
    </>
  )
}
