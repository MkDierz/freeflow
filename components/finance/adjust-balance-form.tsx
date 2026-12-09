"use client"

import { useState } from "react"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"

import { adjustBalanceForm } from "@/lib/actions/finance"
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

function fieldErrors(state: FinanceActionResult, name: string) {
  if (state.ok) return undefined
  return state.fieldErrors?.[name]?.join(" ")
}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Recording…" : "Record adjustment"}
    </Button>
  )
}

export function AdjustBalanceForm({
  walletId,
  walletName,
  currentBalanceLabel,
  balancePlain,
  decimalPlaces,
  defaultOccurredAt,
}: {
  walletId: string
  walletName: string
  currentBalanceLabel: string
  /** Plain numeric string of the tracked balance (preview math only). */
  balancePlain: string
  decimalPlaces: number
  defaultOccurredAt: string
}) {
  const [target, setTarget] = useState("")
  const [occurredAt, setOccurredAt] = useState(defaultOccurredAt)
  const [note, setNote] = useState("")
  const [tags, setTags] = useState("")

  const action = adjustBalanceForm.bind(null, walletId)
  const [state, formAction] = useActionState<FinanceActionResult, FormData>(
    action,
    { ok: false }
  )

  // Preview only — the server computes the exact Decimal adjustment.
  const targetNumber = Number(target)
  const balanceNumber = Number(balancePlain)
  const previewDelta =
    target.trim() !== "" &&
    Number.isFinite(targetNumber) &&
    Number.isFinite(balanceNumber)
      ? targetNumber - balanceNumber
      : null

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Adjust balance — {walletName}</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel>Tracked balance</FieldLabel>
              <p className="text-lg font-medium">{currentBalanceLabel}</p>
              <FieldDescription>
                Enter the real balance from your bank or account. The difference
                is recorded as an adjustment transaction.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="targetActualBalance">
                Actual balance
              </FieldLabel>
              <Input
                id="targetActualBalance"
                name="targetActualBalance"
                value={target}
                onChange={(event) => setTarget(event.currentTarget.value)}
                inputMode="decimal"
                required
                aria-invalid={!!fieldErrors(state, "targetActualBalance")}
              />
              {previewDelta !== null && previewDelta !== 0 ? (
                <FieldDescription>
                  Adjustment of {previewDelta > 0 ? "+" : "−"}
                  {Math.abs(previewDelta).toFixed(decimalPlaces)} will be
                  recorded.
                </FieldDescription>
              ) : previewDelta === 0 ? (
                <FieldDescription>
                  Already reconciled — no adjustment needed.
                </FieldDescription>
              ) : null}
              {fieldErrors(state, "targetActualBalance") ? (
                <FieldDescription>
                  {fieldErrors(state, "targetActualBalance")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="adjustOccurredAt">
                Date &amp; time
              </FieldLabel>
              <Input
                id="adjustOccurredAt"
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
              <FieldLabel htmlFor="adjustNote">Note (optional)</FieldLabel>
              <Input
                id="adjustNote"
                name="note"
                value={note}
                onChange={(event) => setNote(event.currentTarget.value)}
                maxLength={500}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="adjustTags">Tags (optional)</FieldLabel>
              <Input
                id="adjustTags"
                name="tags"
                value={tags}
                onChange={(event) => setTags(event.currentTarget.value)}
                placeholder="recurring, reconciled"
              />
              <FieldDescription>Comma-separated.</FieldDescription>
              {fieldErrors(state, "tags") ? (
                <FieldDescription>
                  {fieldErrors(state, "tags")}
                </FieldDescription>
              ) : null}
            </Field>
            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Balance adjusted.
              </p>
            ) : state.formError && !state.fieldErrors ? (
              <p role="alert" className="text-sm text-destructive">
                {state.formError}
              </p>
            ) : null}
            <div>
              <SubmitButton />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
    </form>
  )
}
