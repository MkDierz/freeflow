import { notFound } from "next/navigation"

import { CurrencyForm } from "@/components/finance/currency-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requirePlatformAdmin } from "@/lib/auth/session"
import { getCurrencyForEdit } from "@/lib/finance/queries"

export default async function EditCurrencyPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requirePlatformAdmin()
  const { id } = await params
  const currency = await getCurrencyForEdit(id)
  if (!currency) notFound()

  return (
    <>
      <SiteHeader title="Edit Currency" backHref="/platform/currencies" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <CurrencyForm
            mode="edit"
            id={currency.id}
            walletCount={currency.walletCount}
            initialValue={{
              id: currency.id,
              code: currency.code,
              name: currency.name,
              symbol: currency.symbol,
              decimalPlaces: currency.decimalPlaces,
              isActive: currency.isActive,
              isDefault: currency.isDefault,
            }}
          />
        </div>
      </div>
    </>
  )
}
