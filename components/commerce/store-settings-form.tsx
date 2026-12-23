"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { updateCommerceSettingsAction } from "@/lib/actions/commerce"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export type StoreSettingsInitial = {
  storeVisibility: "PUBLIC" | "PRIVATE" | "DISABLED"
  storeDisplayName: string
  storeDescription: string
  paymentInstructions: string
  defaultSalesWalletId: string | null
  defaultSalesCategoryId: string | null
}

const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"

export function StoreSettingsForm({
  initial,
  wallets,
  categories,
  companySlug,
}: {
  initial: StoreSettingsInitial
  wallets: Array<{ id: string; label: string }>
  categories: Array<{ id: string; label: string }>
  companySlug: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [visibility, setVisibility] = useState(initial.storeVisibility)
  const [displayName, setDisplayName] = useState(initial.storeDisplayName)
  const [description, setDescription] = useState(initial.storeDescription)
  const [instructions, setInstructions] = useState(initial.paymentInstructions)
  const [walletId, setWalletId] = useState(initial.defaultSalesWalletId ?? "")
  const [categoryId, setCategoryId] = useState(
    initial.defaultSalesCategoryId ?? ""
  )
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const result = await updateCommerceSettingsAction({
        storeVisibility: visibility,
        storeDisplayName: displayName || null,
        storeDescription: description || null,
        paymentInstructions: instructions || null,
        defaultSalesWalletId: walletId || null,
        defaultSalesCategoryId: categoryId || null,
      })
      if (!result.ok) {
        setError(result.formError ?? "Unable to save store settings.")
        return
      }
      setSaved(true)
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        <Field>
          <FieldLabel>Store visibility</FieldLabel>
          <select
            className={selectClass}
            value={visibility}
            onChange={(e) =>
              setVisibility(
                e.target.value as StoreSettingsInitial["storeVisibility"]
              )
            }
            disabled={isPending}
          >
            <option value="PUBLIC">
              Public — anyone can browse &amp; buy (login to buy)
            </option>
            <option value="PRIVATE">
              Private — members &amp; existing clients only
            </option>
            <option value="DISABLED">Disabled — storefront off</option>
          </select>
          <p className="text-sm text-muted-foreground">
            Your store lives at <code>/company/{companySlug}/shop</code>.
            Published offerings only appear while the store is visible.
          </p>
        </Field>
        <Field>
          <FieldLabel htmlFor="store-display-name">
            Store display name
          </FieldLabel>
          <Input
            id="store-display-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={isPending}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="store-description">Store description</FieldLabel>
          <Textarea
            id="store-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isPending}
            rows={2}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="store-payment-instructions">
            Manual payment instructions (shown to clients after booking)
          </FieldLabel>
          <Textarea
            id="store-payment-instructions"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            disabled={isPending}
            rows={3}
            placeholder="e.g. Bank transfer to …, then submit the reference on your order page."
          />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="store-wallet">Default sales wallet</FieldLabel>
            <select
              id="store-wallet"
              className={selectClass}
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              disabled={isPending}
            >
              <option value="">Auto (main wallet in offering currency)</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="store-category">
              Default sales category
            </FieldLabel>
            <select
              id="store-category"
              className={selectClass}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              disabled={isPending}
            >
              <option value="">sales (auto)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </FieldGroup>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-muted-foreground">
          Saved.
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save store settings"}
        </Button>
      </div>
    </form>
  )
}
