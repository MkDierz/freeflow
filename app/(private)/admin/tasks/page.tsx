import { redirect } from "next/navigation"

import { SiteHeader } from "@/components/shared/site-header"
import { TasksTable } from "@/components/commerce/tasks-table"
import { getTenantContext, requireSession } from "@/lib/auth/session"
import { getStaffTasks, parseTasksQuery } from "@/lib/commerce/queries"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export default async function AdminTasksPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  await requireSession()
  const tenant = await getTenantContext()
  if (!tenant) redirect("/onboarding")
  if (
    !tenant.features.includes("tasks") &&
    !tenant.features.includes("orders")
  ) {
    redirect("/dashboard?admin-required=1")
  }

  const rawSearchParams = await searchParams
  const query = parseTasksQuery(rawSearchParams)
  const canSeeAll =
    tenant.features.includes("orders") || tenant.features.includes("payments")
  const result = await getStaffTasks(query, tenant)

  return (
    <>
      <SiteHeader title="My Tasks" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <TasksTable
              query={query}
              result={result}
              currentParams={toURLSearchParams(rawSearchParams)}
              canSeeAll={canSeeAll}
            />
          </div>
        </div>
      </div>
    </>
  )
}
