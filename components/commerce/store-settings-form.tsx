"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { updateCommerceSettingsAction } from "@/lib/actions/commerce"
import { FieldCombobox } from "@/components/shared/field-combobox"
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
          <FieldCombobox
            options={[
              {
                value: "PUBLIC",
                label: "Public — anyone can browse & buy (login to buy)",
              },
              {
                value: "PRIVATE",
                label: "Private — members & existing clients only",
              },
              { value: "DISABLED", label: "Disabled — storefront off" },
            ]}
            value={visibility}
            onChange={(next) =>
              setVisibility(next as StoreSettingsInitial["storeVisibility"])
            }
            disabled={isPending}
          />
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
            <FieldCombobox
              id="store-wallet"
              options={[
                {
                  value: "",
                  label: "Auto (main wallet in offering currency)",
                },
                ...wallets.map((w) => ({ value: w.id, label: w.label })),
              ]}
              value={walletId}
              onChange={setWalletId}
              disabled={isPending}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="store-category">
              Default sales category
            </FieldLabel>
            <FieldCombobox
              id="store-category"
              options={[
                { value: "", label: "sales (auto)" },
                ...categories.map((c) => ({ value: c.id, label: c.label })),
              ]}
              value={categoryId}
              onChange={setCategoryId}
              disabled={isPending}
            />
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
