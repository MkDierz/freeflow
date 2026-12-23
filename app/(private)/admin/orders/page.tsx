import { redirect } from "next/navigation"

import { OrdersTable } from "@/components/commerce/orders-table"
import { SiteHeader } from "@/components/shared/site-header"
import { getTenantContext, requireSession } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { getStaffOrders, parseOrdersQuery } from "@/lib/commerce/queries"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  await requireSession()
  const tenant = await getTenantContext()
  if (!tenant) redirect("/onboarding")
  const features = tenant.features
  if (
    !features.includes("orders") &&
    !features.includes("tasks") &&
    !features.includes("payments")
  ) {
    redirect("/dashboard?admin-required=1")
  }

  const rawSearchParams = await searchParams
  const query = parseOrdersQuery(rawSearchParams)
  const [result, activeSteps] = await Promise.all([
    getStaffOrders(query, tenant),
    prisma.orderWorkflowStep.findMany({
      where: { order: { companyId: tenant.companyId }, status: "ACTIVE" },
      select: { name: true },
      distinct: ["name"],
      orderBy: { name: "asc" },
    }),
  ])

  return (
    <>
      <SiteHeader title="Orders" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <OrdersTable
              query={query}
              result={result}
              currentParams={toURLSearchParams(rawSearchParams)}
              stepOptions={activeSteps.map((s) => s.name)}
              canCreate={features.includes("orders")}
            />
          </div>
        </div>
      </div>
    </>
  )
}
