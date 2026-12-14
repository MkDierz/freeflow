"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { createClientOrderAction } from "@/lib/actions/commerce"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export function ClientBookingForm({ offeringId }: { offeringId: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [quantity, setQuantity] = useState("1")
  const [requestedDate, setRequestedDate] = useState("")
  const [phone, setPhone] = useState("")
  const [requirementsNote, setRequirementsNote] = useState("")

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await createClientOrderAction({
        offeringId,
        quantity: Number(quantity) || 1,
        requestedDate: requestedDate || null,
        phone: phone || null,
        requirementsNote: requirementsNote || null,
      })
      if (!result.ok) {
        setError(result.formError ?? "Unable to place this order.")
        return
      }
      if (result.id) {
        router.push(`/account/orders/${result.id}`)
        router.refresh()
      }
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <FieldGroup>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="booking-quantity">Quantity</FieldLabel>
            <Input
              id="booking-quantity"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={isPending}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="booking-date">Needed by (optional)</FieldLabel>
            <Input
              id="booking-date"
              type="date"
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
              disabled={isPending}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="booking-phone">Phone (optional)</FieldLabel>
          <Input
            id="booking-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={isPending}
            autoComplete="tel"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="booking-note">
            Requirements / notes for the company
          </FieldLabel>
          <Textarea
            id="booking-note"
            value={requirementsNote}
            onChange={(e) => setRequirementsNote(e.target.value)}
            disabled={isPending}
            rows={3}
          />
        </Field>
      </FieldGroup>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={isPending}>
        {isPending ? "Placing order…" : "Book / buy now"}
      </Button>
      <p className="text-xs text-muted-foreground">
        You’ll get payment instructions next. The company confirms manual
        payments before fulfillment starts (or before handover, if this offering
        says so).
      </p>
    </form>
  )
}
