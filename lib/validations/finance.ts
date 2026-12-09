import { z } from "zod"

import { parseMoney } from "@/lib/finance/money"
import { parseDateTimeLocal } from "@/lib/finance/time"

/** Signed decimal string, e.g. `"1500"`, `"99.95"`, `"-40.5"`. */
export const moneyString = z
  .string()
  .trim()
  .max(30)
  .regex(/^-?\d+(\.\d+)?$/, "Enter a valid amount.")

const positiveMoneyString = moneyString.refine(
  (value) => parseMoney(value).gt(0),
  "Amount must be greater than zero."
)

const optionalString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value === "" ? null : value || null))

const optionalId = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value === "" ? null : value || null))

const datetimeLocalString = z
  .string()
  .trim()
  .min(1, "Date and time are required")
  .refine(
    (value) => parseDateTimeLocal(value) !== null,
    "Enter a valid date and time."
  )

/** Comma-separated or repeated tag names, deduped case-insensitively. */
export const financeTagList = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .default([])
  .transform((value) => {
    const raw = Array.isArray(value) ? value : value.split(",")
    const seen = new Set<string>()
    const result: string[] = []
    for (const item of raw) {
      const name = item.trim()
      if (!name) continue
      const key = name.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      result.push(name)
    }
    return result
  })
  .refine((value) => value.length <= 20, "At most 20 tags per transaction.")

export const walletCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  currencyId: z.string().trim().min(1, "Choose a currency"),
  initialBalance: moneyString.default("0"),
  makeMain: z.boolean().default(false),
})

export const walletUpdateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  initialBalance: moneyString.optional(),
})

export const adjustmentSchema = z.object({
  targetActualBalance: moneyString,
  occurredAt: datetimeLocalString,
  note: optionalString.pipe(z.string().max(500).nullable()),
  tags: financeTagList,
})

export const transactionFormSchema = z
  .object({
    mode: z.enum(["single", "transfer"]),
    type: z.enum(["INCOME", "EXPENSE"]).optional().nullable(),
    walletId: optionalId,
    amount: positiveMoneyString.optional().nullable(),
    sourceWalletId: optionalId,
    destinationWalletId: optionalId,
    sourceAmount: positiveMoneyString.optional().nullable(),
    destinationAmount: positiveMoneyString.optional().nullable(),
    categoryId: optionalId,
    newCategoryName: optionalString,
    newCategoryParentId: optionalId,
    occurredAt: datetimeLocalString,
    note: optionalString.pipe(z.string().max(500).nullable()),
    tags: financeTagList,
  })
  .refine(
    (data) =>
      data.mode === "transfer" ||
      (!!data.walletId && !!data.amount && !!data.type),
    {
      message: "Wallet, amount and type are required.",
      path: ["amount"],
    }
  )
  .refine(
    (data) =>
      data.mode !== "transfer" ||
      (!!data.sourceWalletId &&
        !!data.destinationWalletId &&
        !!data.sourceAmount),
    {
      message: "Source wallet, destination wallet and amount are required.",
      path: ["sourceAmount"],
    }
  )

export type TransactionFormInput = z.infer<typeof transactionFormSchema>

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  parentId: optionalId,
})

export const currencySchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(
      z.string().regex(/^[A-Z]{2,5}$/, "Enter a 2–5 letter currency code.")
    ),
  name: z.string().trim().min(1, "Name is required").max(80),
  symbol: z.string().trim().min(1, "Symbol is required").max(5),
  decimalPlaces: z.coerce
    .number()
    .int("Decimal places must be a whole number.")
    .min(0, "Decimal places must be between 0 and 4.")
    .max(4, "Decimal places must be between 0 and 4."),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
})

export const masterCategorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  parentId: optionalId,
})

export const masterFinanceTagSchema = z.object({
  slug: z.string().trim().min(1, "Tag is required").max(80),
})
