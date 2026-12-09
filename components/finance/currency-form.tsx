"use client"

import { useState } from "react"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"

import {
  createCurrencyForm,
  updateCurrencyForm,
} from "@/lib/actions/finance-admin"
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
import { Switch } from "@/components/ui/switch"

export type CurrencyFormInitialValue = {
  id?: string
  code?: string
  name?: string
  symbol?: string
  decimalPlaces?: number
  isActive?: boolean
  isDefault?: boolean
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
          ? "Create Currency"
          : "Save Currency"}
    </Button>
  )
}

export function CurrencyForm({
  mode,
  id,
  initialValue = {},
  walletCount = 0,
}: {
  mode: "create" | "edit"
  id?: string
  initialValue?: CurrencyFormInitialValue
  walletCount?: number
}) {
  const [code, setCode] = useState(initialValue.code ?? "")
  const [name, setName] = useState(initialValue.name ?? "")
  const [symbol, setSymbol] = useState(initialValue.symbol ?? "")
  const [decimalPlaces, setDecimalPlaces] = useState(
    String(initialValue.decimalPlaces ?? 2)
  )
  const [isActive, setIsActive] = useState(initialValue.isActive ?? true)
  const [isDefault, setIsDefault] = useState(initialValue.isDefault ?? false)

  const action =
    mode === "create"
      ? createCurrencyForm
      : updateCurrencyForm.bind(null, id ?? initialValue.id ?? "")
  const [state, formAction] = useActionState<FinanceActionResult, FormData>(
    action,
    { ok: false }
  )

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>
            {mode === "create" ? "New currency" : "Edit currency"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="code">Code</FieldLabel>
              <Input
                id="code"
                name="code"
                value={code}
                onChange={(event) => setCode(event.currentTarget.value)}
                required
                maxLength={5}
                placeholder="IDR"
                aria-invalid={!!fieldErrors(state, "code")}
              />
              <FieldDescription>
                2–5 letters, stored uppercase.
              </FieldDescription>
              {fieldErrors(state, "code") ? (
                <FieldDescription>
                  {fieldErrors(state, "code")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                required
                maxLength={80}
                placeholder="Indonesian Rupiah"
                aria-invalid={!!fieldErrors(state, "name")}
              />
              {fieldErrors(state, "name") ? (
                <FieldDescription>
                  {fieldErrors(state, "name")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="symbol">Symbol</FieldLabel>
              <Input
                id="symbol"
                name="symbol"
                value={symbol}
                onChange={(event) => setSymbol(event.currentTarget.value)}
                required
                maxLength={5}
                placeholder="Rp"
                aria-invalid={!!fieldErrors(state, "symbol")}
              />
              {fieldErrors(state, "symbol") ? (
                <FieldDescription>
                  {fieldErrors(state, "symbol")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="decimalPlaces">Decimal places</FieldLabel>
              <Input
                id="decimalPlaces"
                name="decimalPlaces"
                type="number"
                min={0}
                max={4}
                step={1}
                value={decimalPlaces}
                onChange={(event) =>
                  setDecimalPlaces(event.currentTarget.value)
                }
                required
                aria-invalid={!!fieldErrors(state, "decimalPlaces")}
              />
              <FieldDescription>
                0–4. Amounts in this currency cannot use more fractional digits.
              </FieldDescription>
              {fieldErrors(state, "decimalPlaces") ? (
                <FieldDescription>
                  {fieldErrors(state, "decimalPlaces")}
                </FieldDescription>
              ) : null}
            </Field>

            <Field orientation="horizontal">
              <Switch
                id="isActive"
                checked={isActive}
                onCheckedChange={setIsActive}
              />
              <input
                type="hidden"
                name="isActive"
                value={isActive ? "true" : "false"}
              />
              <FieldLabel htmlFor="isActive">Active</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Switch
                id="isDefault"
                checked={isDefault}
                onCheckedChange={setIsDefault}
              />
              <input
                type="hidden"
                name="isDefault"
                value={isDefault ? "true" : "false"}
              />
              <FieldLabel htmlFor="isDefault">
                Default for new users&apos; main wallets
              </FieldLabel>
            </Field>
            {walletCount > 0 ? (
              <FieldDescription>
                Used by {walletCount} wallet{walletCount === 1 ? "" : "s"} —
                this currency cannot be deleted, only deactivated.
              </FieldDescription>
            ) : null}

            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Saved.{" "}
                <Link href="/admin/finance/currencies" className="underline">
                  Back to currencies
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
                render={<Link href="/admin/finance/currencies" />}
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
