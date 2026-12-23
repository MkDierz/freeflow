import { CompanySettingsForm } from "@/components/admin/company-settings-form"
import { StoreSettingsForm } from "@/components/commerce/store-settings-form"
import { SiteHeader } from "@/components/shared/site-header"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireFeature } from "@/lib/auth/session"
import { getSettingsFormData } from "@/lib/commerce/queries"
import { prisma } from "@/lib/db"

export default async function CompanySettingsPage() {
  const session = await requireFeature("company-settings")
  const [company, store] = await Promise.all([
    prisma.company.findUniqueOrThrow({
      where: { id: session.companyId },
    }),
    getSettingsFormData(session.companyId),
  ])

  const categoryById = new Map(store.categories.map((c) => [c.id, c]))
  const categoryOptions = store.categories.map((c) => ({
    id: c.id,
    label: c.parentId
      ? `${categoryById.get(c.parentId)?.name ?? "Category"} › ${c.name}`
      : c.name,
  }))

  return (
    <>
      <SiteHeader title="Company Settings" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <div className="max-w-2xl">
            <CompanySettingsForm
              initialValue={{
                name: company.name,
                slug: company.slug,
                blogVisibility: company.blogVisibility,
                blogDisplayName: company.blogDisplayName ?? "",
                blogDescription: company.blogDescription ?? "",
                logoUrl: company.logoUrl ?? "",
              }}
            />
          </div>
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Storefront &amp; payments</CardTitle>
              <CardDescription>
                Sell products, services, and bundles at{" "}
                <code>/company/{company.slug}/shop</code>. Verified payments are
                recorded as income in Finance.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StoreSettingsForm
                companySlug={company.slug}
                wallets={store.wallets.map((w) => ({
                  id: w.id,
                  label: `${w.name} (${w.currency.code})${w.isMain ? " — main" : ""}`,
                }))}
                categories={categoryOptions}
                initial={{
                  storeVisibility:
                    (store.settings?.storeVisibility as
                      "PUBLIC" | "PRIVATE" | "DISABLED" | null) ?? "DISABLED",
                  storeDisplayName: store.settings?.storeDisplayName ?? "",
                  storeDescription: store.settings?.storeDescription ?? "",
                  paymentInstructions:
                    store.settings?.paymentInstructions ?? "",
                  defaultSalesWalletId:
                    store.settings?.defaultSalesWalletId ?? null,
                  defaultSalesCategoryId:
                    store.settings?.defaultSalesCategoryId ?? null,
                }}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}
