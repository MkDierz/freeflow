import { CurrencyForm } from "@/components/finance/currency-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requirePlatformAdmin } from "@/lib/auth/session"

export default async function NewCurrencyPage() {
  await requirePlatformAdmin()

  return (
    <>
      <SiteHeader title="New Currency" backHref="/platform/currencies" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <CurrencyForm mode="create" />
        </div>
      </div>
    </>
  )
}
