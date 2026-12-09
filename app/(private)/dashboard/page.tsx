import { SectionCards } from "@/components/section-cards"
import { SiteHeader } from "@/components/site-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { ViewsChart } from "@/components/views-chart"
import { getSiteDailyViews, parseAnalyticsRange } from "@/lib/analytics"
import { requireFeature } from "@/lib/auth-session"
import type { RawSearchParams } from "@/lib/table-query"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  await requireFeature("dashboard")
  const query = await searchParams
  const adminRequired = query["admin-required"] === "1"
  const range = parseAnalyticsRange(query.range)
  const dailyViews = await getSiteDailyViews(range)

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
                  Your account is signed in, but it does not have access. Add a{" "}
                  <code>UserRole</code> for <code>admin</code> or{" "}
                  <code>writter</code>, plus the required{" "}
                  <code>RoleFeature</code>. Posts routes are under{" "}
                  <code>/admin/posts</code> and <code>/admin/tags</code>.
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
            <SectionCards />
          </div>
        </div>
      </div>
    </>
  )
}
