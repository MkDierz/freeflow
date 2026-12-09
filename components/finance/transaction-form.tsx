"use client"

import { useEffect, useState } from "react"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"
import { useRouter } from "next/navigation"

import {
  createTransactionForm,
  updateTransactionForm,
} from "@/lib/actions/finance"
import type { FinanceActionResult } from "@/lib/finance/mutations"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type TransactionWalletOption = {
  id: string
  label: string
  currencyCode: string
  decimalPlaces: number
}

export type TransactionCategoryOption = { id: string; label: string }

export type TransactionFormInitialValue = {
  id?: string
  kind?: "single" | "transfer" | "adjustment"
  type?: "INCOME" | "EXPENSE"
  walletId?: string
  amount?: string
  sourceWalletId?: string
  destinationWalletId?: string
  sourceAmount?: string
  destinationAmount?: string
  categoryId?: string
  note?: string
  occurredAt?: string
  tags?: string
  /** Edit-transfer wallet labels (wallets are frozen on transfers). */
  sourceWalletLabel?: string
  destinationWalletLabel?: string
  /** Edit-adjustment labels (wallet and category are frozen). */
  frozenWalletLabel?: string
  frozenCategoryLabel?: string
}

const NEW_CATEGORY = "__new__"

function fieldErrors(state: FinanceActionResult, name: string) {
  if (state.ok) return undefined
  return state.fieldErrors?.[name]?.join(" ")
}

function SubmitButton({ mode }: { mode: "create" | "edit" }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending
        ? "Saving…"
        : mode === "create"
          ? "Create Transaction"
          : "Save Transaction"}
    </Button>
  )
}

function FormSelect({
  id,
  label,
  value,
  onChange,
  options,
  disabled,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly { label: string; value: string }[]
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={options.map((option) => ({
          label: option.label,
          value: option.value,
        }))}
        value={value}
        disabled={disabled}
        onValueChange={(next) => onChange(next ?? "")}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value || "empty"} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

export function TransactionForm({
  mode,
  id,
  initialValue = {},
  wallets,
  categories,
  rootCategories,
  defaultMode = "single",
}: {
  mode: "create" | "edit"
  id?: string
  initialValue?: TransactionFormInitialValue
  wallets: TransactionWalletOption[]
  categories: TransactionCategoryOption[]
  rootCategories: TransactionCategoryOption[]
  defaultMode?: "single" | "transfer"
}) {
  const router = useRouter()
  const kind = initialValue.kind ?? (mode === "create" ? defaultMode : "single")
  const isTransfer = kind === "transfer"
  const isAdjustment = kind === "adjustment"
  const frozen = mode === "edit" && (isTransfer || isAdjustment)

  const [txnMode, setTxnMode] = useState<"single" | "transfer">(
    isTransfer ? "transfer" : "single"
  )
  const [type, setType] = useState<"INCOME" | "EXPENSE">(
    initialValue.type ?? "EXPENSE"
  )
  const [walletId, setWalletId] = useState(initialValue.walletId ?? "")
  const [amount, setAmount] = useState(initialValue.amount ?? "")
  const [sourceWalletId, setSourceWalletId] = useState(
    initialValue.sourceWalletId ?? ""
  )
  const [destinationWalletId, setDestinationWalletId] = useState(
    initialValue.destinationWalletId ?? ""
  )
  const [sourceAmount, setSourceAmount] = useState(
    initialValue.sourceAmount ?? ""
  )
  const [destinationAmount, setDestinationAmount] = useState(
    initialValue.destinationAmount ?? ""
  )
  const [categorySelection, setCategorySelection] = useState(
    initialValue.categoryId ?? ""
  )
  const [newCategoryName, setNewCategoryName] = useState("")
  const [newCategoryParentId, setNewCategoryParentId] = useState("")
  const [occurredAt, setOccurredAt] = useState(initialValue.occurredAt ?? "")
  const [note, setNote] = useState(initialValue.note ?? "")
  const [tags, setTags] = useState(initialValue.tags ?? "")

  const action =
    mode === "create"
      ? createTransactionForm
      : updateTransactionForm.bind(null, id ?? initialValue.id ?? "")
  const [state, formAction] = useActionState<FinanceActionResult, FormData>(
    action,
    { ok: false }
  )

  useEffect(() => {
    if (state.ok && mode === "create") {
      router.push("/finance/transactions")
      router.refresh()
    }
  }, [state.ok, mode, router])

  const walletOptions = wallets.map((wallet) => ({
    label: wallet.label,
    value: wallet.id,
  }))
  const categoryOptions = [
    {
      label: isTransfer ? "Transfer (system category)" : "Choose a category",
      value: "",
    },
    ...categories.map((category) => ({
      label: category.label,
      value: category.id,
    })),
    { label: "Create new category…", value: NEW_CATEGORY },
  ]
  const rootOptions = [
    { label: "Root category (no parent)", value: "" },
    ...rootCategories.map((category) => ({
      label: category.label,
      value: category.id,
    })),
  ]

  const amountCurrency =
    txnMode === "transfer"
      ? wallets.find((wallet) => wallet.id === sourceWalletId)
      : wallets.find((wallet) => wallet.id === walletId)

  const categoryError =
    fieldErrors(state, "categoryId") ?? fieldErrors(state, "category")

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <input
        type="hidden"
        name="mode"
        value={isAdjustment ? "single" : txnMode}
      />
      <input type="hidden" name="type" value={isAdjustment ? "INCOME" : type} />
      <Card>
        <CardHeader>
          <CardTitle>
            {mode === "create"
              ? "New transaction"
              : isTransfer
                ? "Edit transfer"
                : isAdjustment
                  ? "Edit adjustment"
                  : "Edit transaction"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            {mode === "create" ? (
              <FormSelect
                id="modeSelect"
                label="Kind"
                value={txnMode}
                onChange={(next) =>
                  setTxnMode(next === "transfer" ? "transfer" : "single")
                }
                options={[
                  { label: "Income / Expense", value: "single" },
                  { label: "Transfer between wallets", value: "transfer" },
                ]}
              />
            ) : null}

            {txnMode === "single" && !isAdjustment ? (
              <>
                <FormSelect
                  id="typeSelect"
                  label="Type"
                  value={type}
                  onChange={(next) =>
                    setType(next === "INCOME" ? "INCOME" : "EXPENSE")
                  }
                  options={[
                    { label: "Income", value: "INCOME" },
                    { label: "Expense", value: "EXPENSE" },
                  ]}
                />
                <input type="hidden" name="walletId" value={walletId} />
                <FormSelect
                  id="walletSelect"
                  label="Wallet"
                  value={walletId}
                  onChange={setWalletId}
                  options={[
                    { label: "Choose a wallet", value: "" },
                    ...walletOptions,
                  ]}
                  placeholder="Choose a wallet"
                />
                {fieldErrors(state, "walletId") ? (
                  <FieldDescription>
                    {fieldErrors(state, "walletId")}
                  </FieldDescription>
                ) : null}
              </>
            ) : null}

            {isAdjustment ? (
              <>
                <input
                  type="hidden"
                  name="walletId"
                  value={initialValue.walletId ?? ""}
                />
                <Field>
                  <FieldLabel>Wallet</FieldLabel>
                  <p className="text-sm text-muted-foreground">
                    {initialValue.frozenWalletLabel}
                  </p>
                  <FieldDescription>
                    Adjustments stay on the wallet they reconciled.
                  </FieldDescription>
                </Field>
              </>
            ) : null}

            {txnMode === "transfer" ? (
              <>
                <input
                  type="hidden"
                  name="sourceWalletId"
                  value={sourceWalletId}
                />
                <input
                  type="hidden"
                  name="destinationWalletId"
                  value={destinationWalletId}
                />
                {frozen ? (
                  <>
                    <Field>
                      <FieldLabel>From wallet</FieldLabel>
                      <p className="text-sm text-muted-foreground">
                        {initialValue.sourceWalletLabel}
                      </p>
                    </Field>
                    <Field>
                      <FieldLabel>To wallet</FieldLabel>
                      <p className="text-sm text-muted-foreground">
                        {initialValue.destinationWalletLabel}
                      </p>
                      <FieldDescription>
                        Transfer wallets cannot be changed. Delete and recreate
                        the transfer to move it.
                      </FieldDescription>
                    </Field>
                  </>
                ) : (
                  <>
                    <FormSelect
                      id="sourceWalletSelect"
                      label="From wallet"
                      value={sourceWalletId}
                      onChange={setSourceWalletId}
                      options={[
                        { label: "Choose a wallet", value: "" },
                        ...walletOptions,
                      ]}
                      placeholder="Choose a wallet"
                    />
                    <FormSelect
                      id="destinationWalletSelect"
                      label="To wallet"
                      value={destinationWalletId}
                      onChange={setDestinationWalletId}
                      options={[
                        { label: "Choose a wallet", value: "" },
                        ...walletOptions,
                      ]}
                      placeholder="Choose a wallet"
                    />
                    {fieldErrors(state, "destinationWalletId") ? (
                      <FieldDescription>
                        {fieldErrors(state, "destinationWalletId")}
                      </FieldDescription>
                    ) : null}
                  </>
                )}
              </>
            ) : null}

            {txnMode === "single" ? (
              <Field>
                <FieldLabel htmlFor="amount">Amount</FieldLabel>
                <Input
                  id="amount"
                  name="amount"
                  value={amount}
                  onChange={(event) => setAmount(event.currentTarget.value)}
                  inputMode="decimal"
                  required
                  aria-invalid={!!fieldErrors(state, "amount")}
                />
                {amountCurrency ? (
                  <FieldDescription>
                    {amountCurrency.currencyCode} allows{" "}
                    {amountCurrency.decimalPlaces} decimal place
                    {amountCurrency.decimalPlaces === 1 ? "" : "s"}.
                  </FieldDescription>
                ) : null}
                {fieldErrors(state, "amount") ? (
                  <FieldDescription>
                    {fieldErrors(state, "amount")}
                  </FieldDescription>
                ) : null}
              </Field>
            ) : (
              <>
                <Field>
                  <FieldLabel htmlFor="sourceAmount">Amount taken</FieldLabel>
                  <Input
                    id="sourceAmount"
                    name="sourceAmount"
                    value={sourceAmount}
                    onChange={(event) =>
                      setSourceAmount(event.currentTarget.value)
                    }
                    inputMode="decimal"
                    required
                    aria-invalid={!!fieldErrors(state, "sourceAmount")}
                  />
                  {fieldErrors(state, "sourceAmount") ? (
                    <FieldDescription>
                      {fieldErrors(state, "sourceAmount")}
                    </FieldDescription>
                  ) : null}
                </Field>
                <Field>
                  <FieldLabel htmlFor="destinationAmount">
                    Amount received (optional)
                  </FieldLabel>
                  <Input
                    id="destinationAmount"
                    name="destinationAmount"
                    value={destinationAmount}
                    onChange={(event) =>
                      setDestinationAmount(event.currentTarget.value)
                    }
                    inputMode="decimal"
                    placeholder="Defaults to the amount taken"
                    aria-invalid={!!fieldErrors(state, "destinationAmount")}
                  />
                  <FieldDescription>
                    Use when currencies differ or fees apply. Leave blank to
                    reuse the amount taken.
                  </FieldDescription>
                  {fieldErrors(state, "destinationAmount") ? (
                    <FieldDescription>
                      {fieldErrors(state, "destinationAmount")}
                    </FieldDescription>
                  ) : null}
                </Field>
              </>
            )}

            {isAdjustment ? (
              <>
                <input
                  type="hidden"
                  name="categoryId"
                  value={initialValue.categoryId ?? ""}
                />
                <Field>
                  <FieldLabel>Category</FieldLabel>
                  <p className="text-sm text-muted-foreground">
                    {initialValue.frozenCategoryLabel}
                  </p>
                </Field>
              </>
            ) : (
              <>
                <input
                  type="hidden"
                  name="categoryId"
                  value={
                    categorySelection === NEW_CATEGORY ? "" : categorySelection
                  }
                />
                <FormSelect
                  id="categorySelect"
                  label="Category"
                  value={categorySelection}
                  onChange={setCategorySelection}
                  options={categoryOptions}
                />
                {categoryError ? (
                  <FieldDescription>{categoryError}</FieldDescription>
                ) : null}
                {categorySelection === NEW_CATEGORY ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="newCategoryName">
                        New category name
                      </FieldLabel>
                      <Input
                        id="newCategoryName"
                        name="newCategoryName"
                        value={newCategoryName}
                        onChange={(event) =>
                          setNewCategoryName(event.currentTarget.value)
                        }
                        required
                        maxLength={80}
                        placeholder="Web hosting"
                      />
                    </Field>
                    <input
                      type="hidden"
                      name="newCategoryParentId"
                      value={newCategoryParentId}
                    />
                    <FormSelect
                      id="newCategoryParentSelect"
                      label="Parent category (optional)"
                      value={newCategoryParentId}
                      onChange={setNewCategoryParentId}
                      options={rootOptions}
                    />
                  </>
                ) : (
                  <input type="hidden" name="newCategoryName" value="" />
                )}
              </>
            )}

            <Field>
              <FieldLabel htmlFor="occurredAt">Date &amp; time</FieldLabel>
              <Input
                id="occurredAt"
                name="occurredAt"
                type="datetime-local"
                value={occurredAt}
                onChange={(event) => setOccurredAt(event.currentTarget.value)}
                required
                aria-invalid={!!fieldErrors(state, "occurredAt")}
              />
              {fieldErrors(state, "occurredAt") ? (
                <FieldDescription>
                  {fieldErrors(state, "occurredAt")}
                </FieldDescription>
              ) : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="note">Note (optional)</FieldLabel>
              <Input
                id="note"
                name="note"
                value={note}
                onChange={(event) => setNote(event.currentTarget.value)}
                maxLength={500}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="tags">Tags (optional)</FieldLabel>
              <Input
                id="tags"
                name="tags"
                value={tags}
                onChange={(event) => setTags(event.currentTarget.value)}
                placeholder="tax-deductible, recurring"
              />
              <FieldDescription>
                Comma-separated. New tags are created and saved to your tag
                list.
              </FieldDescription>
              {fieldErrors(state, "tags") ? (
                <FieldDescription>
                  {fieldErrors(state, "tags")}
                </FieldDescription>
              ) : null}
            </Field>

            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Saved.{" "}
                <Link href="/finance/transactions" className="underline">
                  Back to transactions
                </Link>
              </p>
            ) : state.formError && !state.fieldErrors ? (
              <p role="alert" className="text-sm text-destructive">
                {state.formError}
              </p>
            ) : null}

            <div className="flex items-center gap-2">
              <SubmitButton mode={mode} />
              <Button
                type="button"
                variant="outline"
                render={<Link href="/finance/transactions" />}
                nativeButton={false}
              >
                Cancel
              </Button>
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
    </form>
  )
}
