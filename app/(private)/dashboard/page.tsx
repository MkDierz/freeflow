import Link from "next/link"

import { SectionCards } from "@/components/section-cards"
import { SiteHeader } from "@/components/site-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ViewsChart } from "@/components/views-chart"
import { getSiteDailyViews, parseAnalyticsRange } from "@/lib/analytics"
import { requireFeature } from "@/lib/auth-session"
import { prisma } from "@/lib/db"
import type { RawSearchParams } from "@/lib/table-query"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireFeature("dashboard")
  const query = await searchParams
  const adminRequired = query["admin-required"] === "1"
  const range = parseAnalyticsRange(query.range)
  const dailyViews = await getSiteDailyViews(range, session.companyId)
  const commerceFeatures = session.tenant.features.filter((f) =>
    ["orders", "tasks", "payments"].includes(f)
  )
  const commerceCounts = commerceFeatures.length
    ? await Promise.all([
        prisma.order.count({
          where: {
            companyId: session.companyId,
            status: { in: ["BOOKED", "IN_PROGRESS"] },
          },
        }),
        prisma.order.count({
          where: {
            companyId: session.companyId,
            paymentStatus: "PAYMENT_CLAIMED",
          },
        }),
        prisma.orderTask.count({
          where: {
            companyId: session.companyId,
            assigneeMembershipId: session.membershipId,
            dueAt: { lt: new Date() },
            status: { notIn: ["DONE", "CANCELLED"] },
          },
        }),
        prisma.orderTask.count({
          where: { companyId: session.companyId, status: "BLOCKED" },
        }),
      ])
    : null

  return (
    <>
      <SiteHeader title="Dashboard" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
            {adminRequired ? (
              <Alert variant="destructive">
                <AlertTitle>Admin access required</AlertTitle>
                <AlertDescription>
                  Your account is signed in, but your company role does not have
                  access to this page. Ask a company admin to check your
                  membership role under <code>/admin/users</code>.
                </AlertDescription>
              </Alert>
            ) : null}
            <div className="px-4 lg:px-6">
              <ViewsChart
                title="Views"
                data={dailyViews}
                basePath="/dashboard"
              />
            </div>
            <SectionCards companyId={session.companyId} />
            {commerceCounts ? (
              <div className="grid gap-4 px-4 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
                {[
                  {
                    label: "Active orders",
                    value: commerceCounts[0],
                    href: "/admin/orders?status=IN_PROGRESS",
                  },
                  {
                    label: "Payments to verify",
                    value: commerceCounts[1],
                    href: "/admin/orders?paymentStatus=PAYMENT_CLAIMED",
                  },
                  {
                    label: "My overdue tasks",
                    value: commerceCounts[2],
                    href: "/admin/tasks?scope=overdue",
                  },
                  {
                    label: "Blocked tasks",
                    value: commerceCounts[3],
                    href: "/admin/tasks?scope=blocked",
                  },
                ].map((stat) => (
                  <Link key={stat.label} href={stat.href} className="block">
                    <Card className="hover:bg-accent/40">
                      <CardHeader>
                        <CardTitle className="text-sm font-medium text-muted-foreground">
                          {stat.label}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-2xl font-semibold">{stat.value}</p>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </>
  )
}
