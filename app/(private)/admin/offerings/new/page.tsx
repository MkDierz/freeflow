import { OfferingForm } from "@/components/commerce/offering-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireCommerceFeature } from "@/lib/auth/session"
import {
  getActiveCurrencies,
  getComponentOptions,
} from "@/lib/commerce/queries"
import { getWorkflowTemplateOptions } from "@/lib/commerce/workflow-templates"

export default async function NewOfferingPage() {
  const session = await requireCommerceFeature("offerings")
  const [currencies, componentOptions, templates] = await Promise.all([
    getActiveCurrencies(),
    getComponentOptions(session.companyId),
    getWorkflowTemplateOptions(),
  ])

  return (
    <>
      <SiteHeader title="New Offering" backHref="/admin/offerings" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <div className="max-w-4xl">
              <OfferingForm
                currencies={currencies}
                componentOptions={componentOptions}
                templates={templates}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
