import { ManualSaleForm } from "@/components/commerce/manual-sale-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireCommerceFeature } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { toMoneyString } from "@/lib/finance/money"

export default async function NewOrderPage() {
  const session = await requireCommerceFeature("orders")
  const companyId = session.companyId
  const [offerings, clients, wallets, categories] = await Promise.all([
    prisma.offering.findMany({
      where: { companyId, status: "PUBLISHED" },
      orderBy: [{ isFeatured: "desc" }, { title: "asc" }],
      select: {
        id: true,
        title: true,
        price: true,
        currencyId: true,
        currency: {
          select: { code: true, symbol: true, decimalPlaces: true },
        },
      },
    }),
    prisma.companyClient.findMany({
      where: { companyId },
      orderBy: { displayName: "asc" },
      select: { id: true, displayName: true, email: true },
    }),
    prisma.financeWallet.findMany({
      where: { companyId, archivedAt: null },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
      select: { id: true, name: true, currencyId: true, isMain: true },
    }),
    prisma.financeCategory.findMany({
      where: { OR: [{ companyId }, { companyId: null }] },
      orderBy: { name: "asc" },
      select: { id: true, name: true, parentId: true },
    }),
  ])

  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const categoryOptions = categories.map((c) => ({
    id: c.id,
    label: c.parentId
      ? `${categoryById.get(c.parentId)?.name ?? "Category"} › ${c.name}`
      : c.name,
  }))

  return (
    <>
      <SiteHeader title="Log Sale" backHref="/admin/orders" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <div className="max-w-3xl">
              {offerings.length ? (
                <ManualSaleForm
                  offerings={offerings.map((o) => ({
                    id: o.id,
                    title: o.title,
                    price: toMoneyString(o.price),
                    currencyId: o.currencyId,
                    currency: o.currency,
                  }))}
                  clients={clients.map((c) => ({
                    id: c.id,
                    label: c.email
                      ? `${c.displayName} (${c.email})`
                      : c.displayName,
                  }))}
                  wallets={wallets}
                  categories={categoryOptions}
                  canRecordPaid={session.tenant.features.includes("payments")}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  No published offerings yet. Publish an offering first, then
                  log sales against it.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
