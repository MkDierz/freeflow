"use client"

import { useActionState, useEffect, useState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { createWalletForm, updateWalletForm } from "@/lib/actions/finance"
import type { FinanceActionResult } from "@/lib/finance/mutations"
import type { FinanceCurrencyRow } from "@/lib/finance/queries"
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
import { Switch } from "@/components/ui/switch"

export type WalletFormInitialValue = {
  id?: string
  name?: string
  /** Input-ready string at the wallet currency's scale. */
  initialBalance?: string
  currencyId?: string
}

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
          ? "Create Wallet"
          : "Save Wallet"}
    </Button>
  )
}

export function WalletForm({
  mode,
  id,
  initialValue = {},
  currencies = [],
  currencyLabel,
  hasMain = false,
  hasTransactions = false,
}: {
  mode: "create" | "edit"
  id?: string
  initialValue?: WalletFormInitialValue
  currencies?: FinanceCurrencyRow[]
  /** Edit mode: the wallet's (immutable) currency, shown read-only. */
  currencyLabel?: string
  hasMain?: boolean
  hasTransactions?: boolean
}) {
  const router = useRouter()
  const [name, setName] = useState(initialValue.name ?? "")
  const [currencyId, setCurrencyId] = useState(initialValue.currencyId ?? "")
  const [initialBalance, setInitialBalance] = useState(
    initialValue.initialBalance ?? "0"
  )
  const [makeMain, setMakeMain] = useState(false)

  const action =
    mode === "create"
      ? createWalletForm
      : updateWalletForm.bind(null, id ?? initialValue.id ?? "")
  const [state, formAction] = useActionState<FinanceActionResult, FormData>(
    action,
    { ok: false }
  )

  useEffect(() => {
    if (state.ok && mode === "create") {
      router.push("/finance/wallets")
      router.refresh()
    }
  }, [state.ok, mode, router])

  const selectedCurrency = currencies.find(
    (currency) => currency.id === currencyId
  )
  const errorMessage = state.ok ? undefined : state.formError

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>
            {mode === "create" ? "New wallet" : "Edit wallet"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                required
                maxLength={80}
                placeholder="Main Account, Wise USD, Cash…"
                aria-invalid={!!fieldErrors(state, "name")}
              />
              {fieldErrors(state, "name") ? (
                <FieldDescription>
                  {fieldErrors(state, "name")}
                </FieldDescription>
              ) : null}
            </Field>

            {mode === "create" ? (
              <Field>
                <FieldLabel htmlFor="currencyId">Currency</FieldLabel>
                <input type="hidden" name="currencyId" value={currencyId} />
                <Select
                  items={currencies.map((currency) => ({
                    label: `${currency.code} — ${currency.name}`,
                    value: currency.id,
                  }))}
                  value={currencyId}
                  onValueChange={(next) => setCurrencyId(next ?? "")}
                >
                  <SelectTrigger id="currencyId" className="w-full">
                    <SelectValue placeholder="Choose a currency" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {currencies.map((currency) => (
                        <SelectItem key={currency.id} value={currency.id}>
                          {currency.code} — {currency.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {fieldErrors(state, "currencyId") ? (
                  <FieldDescription>
                    {fieldErrors(state, "currencyId")}
                  </FieldDescription>
                ) : null}
              </Field>
            ) : (
              <Field>
                <FieldLabel>Currency</FieldLabel>
                <p className="text-sm text-muted-foreground">{currencyLabel}</p>
                <FieldDescription>
                  A wallet&apos;s currency cannot be changed after creation.
                </FieldDescription>
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="initialBalance">Initial balance</FieldLabel>
              <Input
                id="initialBalance"
                name="initialBalance"
                value={initialBalance}
                disabled={mode === "edit" && hasTransactions}
                onChange={(event) =>
                  setInitialBalance(event.currentTarget.value)
                }
                inputMode="decimal"
                required={mode === "create"}
                aria-invalid={!!fieldErrors(state, "initialBalance")}
              />
              {mode === "edit" && hasTransactions ? (
                <FieldDescription>
                  Locked because this wallet has transactions. Use balance
                  adjustment on the wallet page to reconcile it.
                </FieldDescription>
              ) : selectedCurrency ? (
                <FieldDescription>
                  {selectedCurrency.code} allows{" "}
                  {selectedCurrency.decimalPlaces} decimal place
                  {selectedCurrency.decimalPlaces === 1 ? "" : "s"}.
                </FieldDescription>
              ) : null}
              {fieldErrors(state, "initialBalance") ? (
                <FieldDescription>
                  {fieldErrors(state, "initialBalance")}
                </FieldDescription>
              ) : null}
            </Field>

            {mode === "create" && hasMain ? (
              <Field orientation="horizontal">
                <Switch
                  id="makeMain"
                  checked={makeMain}
                  onCheckedChange={setMakeMain}
                />
                <input
                  type="hidden"
                  name="makeMain"
                  value={makeMain ? "on" : ""}
                />
                <FieldLabel htmlFor="makeMain">
                  Make this the main wallet
                </FieldLabel>
              </Field>
            ) : null}

            {errorMessage ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage}
              </p>
            ) : null}
            {state.ok && mode === "edit" ? (
              <p role="status" className="text-sm text-muted-foreground">
                Saved.
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              <SubmitButton mode={mode} />
              <Button
                type="button"
                variant="outline"
                render={<Link href="/finance/wallets" />}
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
