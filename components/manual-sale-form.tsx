"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { createManualSaleAction } from "@/lib/actions/commerce"
import { formatMoney } from "@/lib/finance/money"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export type ManualSaleOffering = {
  id: string
  title: string
  price: string
  currencyId: string
  currency: { code: string; symbol: string; decimalPlaces: number }
}

export type ManualSaleWallet = {
  id: string
  name: string
  currencyId: string
  isMain: boolean
}

const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"

export function ManualSaleForm({
  offerings,
  clients,
  wallets,
  categories,
  canRecordPaid,
}: {
  offerings: ManualSaleOffering[]
  clients: Array<{ id: string; label: string }>
  wallets: ManualSaleWallet[]
  categories: Array<{ id: string; label: string }>
  canRecordPaid: boolean
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [offeringId, setOfferingId] = useState(offerings[0]?.id ?? "")
  const [quantity, setQuantity] = useState("1")
  const [totalOverride, setTotalOverride] = useState("")
  const [clientMode, setClientMode] = useState<"existing" | "new">(
    clients.length ? "existing" : "new"
  )
  const [clientId, setClientId] = useState(clients[0]?.id ?? "")
  const [clientName, setClientName] = useState("")
  const [clientEmail, setClientEmail] = useState("")
  const [clientPhone, setClientPhone] = useState("")
  const [requirementsNote, setRequirementsNote] = useState("")
  const [requestedDate, setRequestedDate] = useState("")
  const [recordAsPaid, setRecordAsPaid] = useState(false)
  const [walletId, setWalletId] = useState("")
  const [categoryId, setCategoryId] = useState("")

  const offering = offerings.find((o) => o.id === offeringId)
  const currencyWallets = useMemo(
    () =>
      wallets.filter((w) => !offering || w.currencyId === offering.currencyId),
    [wallets, offering]
  )
  const effectiveWalletId =
    walletId && currencyWallets.some((w) => w.id === walletId)
      ? walletId
      : (currencyWallets.find((w) => w.isMain)?.id ??
        currencyWallets[0]?.id ??
        "")

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors({})
    startTransition(async () => {
      const result = await createManualSaleAction({
        offeringId,
        quantity: Number(quantity) || 1,
        totalOverride: totalOverride || null,
        clientId: clientMode === "existing" ? clientId || null : null,
        clientName: clientMode === "new" ? clientName : null,
        clientEmail: clientMode === "new" ? clientEmail || null : null,
        clientPhone: clientMode === "new" ? clientPhone || null : null,
        requirementsNote: requirementsNote || null,
        requestedDate: requestedDate || null,
        recordAsPaid: recordAsPaid && canRecordPaid,
        walletId: effectiveWalletId || null,
        categoryId: categoryId || null,
      })
      if (!result.ok) {
        setError(result.formError ?? "Unable to log the sale.")
        const messages: Record<string, string> = {}
        for (const [key, values] of Object.entries(result.fieldErrors ?? {})) {
          if (values[0]) messages[key] = values[0]
        }
        setFieldErrors(messages)
        return
      }
      if (result.id) router.push(`/admin/orders/${result.id}`)
      else router.push("/admin/orders")
      router.refresh()
    })
  }

  const err = (key: string) =>
    fieldErrors[key] ? (
      <p className="text-sm text-destructive">{fieldErrors[key]}</p>
    ) : null

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        <div className="grid gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="sale-offering">Offering</FieldLabel>
            <select
              id="sale-offering"
              className={selectClass}
              value={offeringId}
              onChange={(e) => setOfferingId(e.target.value)}
              disabled={isPending}
              required
            >
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title} — {formatMoney(o.price, o.currency)}
                </option>
              ))}
            </select>
            {err("offeringId")}
          </Field>
          <Field>
            <FieldLabel htmlFor="sale-quantity">Quantity</FieldLabel>
            <Input
              id="sale-quantity"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={isPending}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sale-total-override">
              Total override (optional)
            </FieldLabel>
            <Input
              id="sale-total-override"
              value={totalOverride}
              onChange={(e) => setTotalOverride(e.target.value)}
              disabled={isPending}
              inputMode="decimal"
              placeholder={
                offering ? formatMoney(offering.price, offering.currency) : ""
              }
            />
            {err("totalOverride")}
          </Field>
          <Field>
            <FieldLabel htmlFor="sale-requested">Requested date</FieldLabel>
            <Input
              id="sale-requested"
              type="date"
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
              disabled={isPending}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel>Client</FieldLabel>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={clientMode === "existing" ? "default" : "outline"}
              disabled={isPending || !clients.length}
              onClick={() => setClientMode("existing")}
            >
              Existing client
            </Button>
            <Button
              type="button"
              size="sm"
              variant={clientMode === "new" ? "default" : "outline"}
              disabled={isPending}
              onClick={() => setClientMode("new")}
            >
              New / walk-in client
            </Button>
          </div>
        </Field>
        {clientMode === "existing" ? (
          <Field>
            <FieldLabel htmlFor="sale-client">Client</FieldLabel>
            <select
              id="sale-client"
              className={selectClass}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              disabled={isPending}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            {err("clientId")}
          </Field>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="sale-client-name">Client name</FieldLabel>
              <Input
                id="sale-client-name"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                disabled={isPending}
              />
              {err("clientName")}
            </Field>
            <Field>
              <FieldLabel htmlFor="sale-client-email">Email</FieldLabel>
              <Input
                id="sale-client-email"
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                disabled={isPending}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="sale-client-phone">Phone</FieldLabel>
              <Input
                id="sale-client-phone"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                disabled={isPending}
              />
            </Field>
          </div>
        )}

        <Field>
          <FieldLabel htmlFor="sale-note">Requirements / note</FieldLabel>
          <Textarea
            id="sale-note"
            value={requirementsNote}
            onChange={(e) => setRequirementsNote(e.target.value)}
            disabled={isPending}
            rows={3}
          />
        </Field>

        {canRecordPaid ? (
          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={recordAsPaid}
                onCheckedChange={(c) => setRecordAsPaid(c === true)}
                disabled={isPending}
              />
              Payment already received — record income in finance now
            </label>
            {recordAsPaid ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="sale-wallet">Wallet</FieldLabel>
                  <select
                    id="sale-wallet"
                    className={selectClass}
                    value={effectiveWalletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    disabled={isPending}
                  >
                    {currencyWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                        {w.isMain ? " (main)" : ""}
                      </option>
                    ))}
                  </select>
                  {err("walletId")}
                </Field>
                <Field>
                  <FieldLabel htmlFor="sale-category">
                    Income category (blank = sales)
                  </FieldLabel>
                  <select
                    id="sale-category"
                    className={selectClass}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    disabled={isPending}
                  >
                    <option value="">sales (default)</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            ) : null}
          </div>
        ) : null}
      </FieldGroup>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={isPending || !offerings.length}>
          {isPending ? "Logging sale…" : "Log sale & create order"}
        </Button>
      </div>
    </form>
  )
}
