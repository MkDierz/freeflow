import { Prisma } from "@prisma/client"

import { FinanceError } from "@/lib/finance/errors"

/**
 * Money handling for the finance tracker.
 *
 * Amounts are `Prisma.Decimal` (backend of `DECIMAL(19, 4)`) everywhere on
 * the server and **strings** at every serialization boundary (Server
 * Component props, form fields, query rows). JavaScript `number` is never
 * used for money math.
 */
export type Money = Prisma.Decimal

export const Decimal = Prisma.Decimal

export type FinanceCurrencyLike = {
  code: string
  symbol: string
  decimalPlaces: number
}

const MONEY_PATTERN = /^-?\d+(\.\d+)?$/

const INVALID_AMOUNT_MESSAGE =
  "Enter a valid amount (digits with an optional decimal point)."

/** Parse a user-supplied money string into a Decimal. Throws on bad input. */
export function parseMoney(value: string): Prisma.Decimal {
  const trimmed = value.trim()
  if (!MONEY_PATTERN.test(trimmed)) {
    throw new FinanceError(INVALID_AMOUNT_MESSAGE)
  }
  try {
    return new Prisma.Decimal(trimmed)
  } catch {
    throw new FinanceError(INVALID_AMOUNT_MESSAGE)
  }
}

/** Canonical storage string (4 decimal places, matching DECIMAL(19, 4)). */
export function toMoneyString(value: Prisma.Decimal | string): string {
  return new Prisma.Decimal(value).toFixed(4)
}

/** Plain input value for form fields, at the currency's own scale. */
export function toMoneyInputValue(
  value: Prisma.Decimal | string,
  decimalPlaces: number
): string {
  return new Prisma.Decimal(value).toFixed(decimalPlaces)
}

/** Reject amounts with more fractional digits than the currency allows. */
export function assertScale(
  amount: Prisma.Decimal,
  decimalPlaces: number,
  label = "Amount"
) {
  if (amount.decimalPlaces() > decimalPlaces) {
    throw new FinanceError(
      `${label} allows at most ${decimalPlaces} decimal ${
        decimalPlaces === 1 ? "place" : "places"
      } for this currency.`
    )
  }
}

export function assertPositive(amount: Prisma.Decimal, label = "Amount") {
  if (!amount.gt(0)) {
    throw new FinanceError(`${label} must be greater than zero.`)
  }
}

export function sumMoney(
  values: Iterable<Prisma.Decimal | string>
): Prisma.Decimal {
  let total = new Prisma.Decimal(0)
  for (const value of values) total = total.plus(value)
  return total
}

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

/** Deterministic display: `-Rp15.000`, `$1,234.56` (no locale surprises). */
export function formatMoney(
  value: Prisma.Decimal | string,
  currency: FinanceCurrencyLike
): string {
  const amount = new Prisma.Decimal(value)
  const negative = amount.isNegative()
  const fixed = amount.abs().toFixed(currency.decimalPlaces)
  const [intPart, fracPart] = fixed.split(".")
  const grouped = groupThousands(intPart)
  return `${negative ? "-" : ""}${currency.symbol}${grouped}${
    fracPart ? `.${fracPart}` : ""
  }`
}

/** `+$120.50` / `-$120.50` for signed ledger display. */
export function formatSignedMoney(
  sign: 1 | -1,
  value: Prisma.Decimal | string,
  currency: FinanceCurrencyLike
): string {
  return `${sign > 0 ? "+" : "-"}${formatMoney(
    new Prisma.Decimal(value).abs(),
    currency
  )}`
}

/**
 * Display-only grouping for money form inputs: `100000` -> `100,000`,
 * `1234.5` -> `1,234.5`. Pure string work — no JS number math.
 */
export function formatMoneyInput(raw: string, decimalPlaces = 0): string {
  const [intRaw = "", fracRaw = ""] = raw.replace(/,/g, "").trim().split(".")
  const intPart = intRaw.replace(/\D/g, "").replace(/^0+(?=\d)/, "")
  const grouped = groupThousands(intPart)
  if (decimalPlaces <= 0) return grouped
  const frac = fracRaw.replace(/\D/g, "").slice(0, decimalPlaces)
  return frac ? `${grouped}.${frac}` : grouped
}

/** Strip input grouping separators back to a canonical decimal string. */
export function parseMoneyInput(display: string): string {
  const cleaned = display.replace(/,/g, "").replace(/\s/g, "")
  if (!/^\d*(?:\.\d*)?$/.test(cleaned)) return ""
  const [intPart = "", fracPart] = cleaned.split(".")
  const int = intPart.replace(/^0+(?=\d)/, "")
  return fracPart !== undefined ? `${int || "0"}.${fracPart}` : int
}
