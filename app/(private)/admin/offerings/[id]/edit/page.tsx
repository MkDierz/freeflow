import Link from "next/link"
import { notFound } from "next/navigation"
import { ExternalLinkIcon } from "lucide-react"

import {
  OfferingForm,
  type OfferingFormInitial,
} from "@/components/commerce/offering-form"
import { SiteHeader } from "@/components/shared/site-header"
import { Button } from "@/components/ui/button"
import { requireCommerceFeature } from "@/lib/auth/session"
import {
  getActiveCurrencies,
  getComponentOptions,
  getCompanyShopInfo,
  getOfferingForEdit,
} from "@/lib/commerce/queries"
import { getWorkflowTemplateOptions } from "@/lib/commerce/workflow-templates"
import { toMoneyInputValue } from "@/lib/finance/money"

export default async function EditOfferingPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const session = await requireCommerceFeature("offerings")
  const [offering, currencies, componentOptions, templates, shopInfo] =
    await Promise.all([
      getOfferingForEdit(id, session.companyId),
      getActiveCurrencies(),
      getComponentOptions(session.companyId, id),
      getWorkflowTemplateOptions(),
      getCompanyShopInfo(session.companyId),
    ])
  if (!offering) notFound()

  // Mirrors post "View public": only link when a public page actually exists.
  const shop = shopInfo?.commerceSettings
  const publicHref =
    offering.status === "PUBLISHED" &&
    !shopInfo?.disabled &&
    shop &&
    shop.storeVisibility !== "DISABLED"
      ? `/company/${shopInfo.slug}/shop/${offering.slug}`
      : null

  const stepKeyById = new Map(offering.workflowSteps.map((s) => [s.id, s.key]))
  const initial: OfferingFormInitial = {
    id: offering.id,
    title: offering.title,
    slug: offering.slug,
    type: offering.type,
    summary: offering.summary,
    description: offering.description,
    coverImage: offering.coverImage,
    coverImageAlt: offering.coverImageAlt,
    price: toMoneyInputValue(offering.price, offering.currency.decimalPlaces),
    currencyId: offering.currencyId,
    processingTimeDays: offering.processingTimeDays,
    processingTimeLabel: offering.processingTimeLabel,
    paymentTiming: offering.paymentTiming,
    isFeatured: offering.isFeatured,
    sortOrder: offering.sortOrder,
    componentIds: offering.bundleComponents.map((c) => c.componentOfferingId),
    workflowTemplateId: offering.workflowTemplateId,
    steps: offering.workflowSteps.map((s) => ({
      key: s.key,
      name: s.name,
      instructions: s.instructions,
      actorType: s.actorType,
      clientVisible: s.clientVisible,
      isStart: s.isStart,
      requiresPayment: s.requiresPayment,
      estimatedDurationMinutes: s.estimatedDurationMinutes,
    })),
    transitions: offering.workflowTransitions.map((t) => ({
      fromKey: stepKeyById.get(t.fromStepId) ?? "",
      toKey: t.toStepId ? (stepKeyById.get(t.toStepId) ?? null) : null,
      label: t.label,
      kind: t.kind,
      requiresNote: t.requiresNote,
    })),
  }

  return (
    <>
      <SiteHeader title="Edit Offering" backHref="/admin/offerings">
        {publicHref ? (
          <Button
            render={<Link href={publicHref} target="_blank" rel="noreferrer" />}
            nativeButton={false}
            variant="outline"
            size="sm"
          >
            <ExternalLinkIcon aria-hidden="true" data-icon="inline-start" />
            View public
          </Button>
        ) : null}
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <div className="max-w-4xl">
              <OfferingForm
                initial={initial}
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
