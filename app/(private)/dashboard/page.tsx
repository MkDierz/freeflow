import { Suspense } from "react"
import Link from "next/link"

import { CardGridSkeleton, ChartSkeleton } from "@/components/shared/loading"
import { SectionCards } from "@/components/dashboard/section-cards"
import { SiteHeader } from "@/components/shared/site-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ViewsChart } from "@/components/shared/views-chart"
import {
  getSiteDailyViews,
  parseAnalyticsRange,
  type AnalyticsRange,
} from "@/lib/analytics/views"
import { requireFeature } from "@/lib/auth/session"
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
  const commerceFeatures = session.tenant.features.filter((f) =>
    ["orders", "tasks", "payments"].includes(f)
  )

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
                  membership role under <code>/admin/members</code>.
                </AlertDescription>
              </Alert>
            ) : null}
            <Suspense
              fallback={
                <div className="px-4 lg:px-6">
                  <ChartSkeleton />
                </div>
              }
            >
              <ViewsChartSection range={range} companyId={session.companyId} />
            </Suspense>
            <Suspense fallback={<CardGridSkeleton className="px-4 lg:px-6" />}>
              <SectionCards companyId={session.companyId} />
            </Suspense>
            {commerceFeatures.length ? (
              <Suspense
                fallback={<CardGridSkeleton className="px-4 lg:px-6" />}
              >
                <CommerceStatsSection
                  companyId={session.companyId}
                  membershipId={session.membershipId}
                />
              </Suspense>
            ) : null}
          </div>
        </div>
      </div>
    </>
  )
}

async function ViewsChartSection({
  range,
  companyId,
}: {
  range: AnalyticsRange
  companyId: string
}) {
  const dailyViews = await getSiteDailyViews(range, companyId)
  return (
    <div className="px-4 lg:px-6">
      <ViewsChart title="Views" data={dailyViews} basePath="/dashboard" />
    </div>
  )
}

async function CommerceStatsSection({
  companyId,
  membershipId,
}: {
  companyId: string
  membershipId: string
}) {
  const [activeOrders, paymentsToVerify, overdueTasks, blockedTasks] =
    await Promise.all([
      prisma.order.count({
        where: {
          companyId,
          status: { in: ["BOOKED", "IN_PROGRESS"] },
        },
      }),
      prisma.order.count({
        where: {
          companyId,
          paymentStatus: "PAYMENT_CLAIMED",
        },
      }),
      prisma.orderTask.count({
        where: {
          assigneeMembershipId: membershipId,
          dueAt: { lt: new Date() },
          status: { notIn: ["DONE", "CANCELLED"] },
        },
      }),
      prisma.orderTask.count({
        where: { companyId, status: "BLOCKED" },
      }),
    ])

  return (
    <div className="grid gap-4 px-4 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
      {[
        {
          label: "Active orders",
          value: activeOrders,
          href: "/admin/orders?status=IN_PROGRESS",
        },
        {
          label: "Payments to verify",
          value: paymentsToVerify,
          href: "/admin/orders?paymentStatus=PAYMENT_CLAIMED",
        },
        {
          label: "My overdue tasks",
          value: overdueTasks,
          href: "/admin/tasks?scope=overdue",
        },
        {
          label: "Blocked tasks",
          value: blockedTasks,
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
  )
}
