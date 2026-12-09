import { CurrenciesTable } from "@/components/finance/currencies-table"
import { SiteHeader } from "@/components/site-header"
import { requireFeature } from "@/lib/auth-session"
import {
  getCurrenciesAdmin,
  parseCurrenciesQuery,
} from "@/lib/finance/queries"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export default async function AdminFinanceCurrenciesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  await requireFeature("finance-admin")
  const rawSearchParams = await searchParams
  const query = parseCurrenciesQuery(rawSearchParams)
  const currentParams = toURLSearchParams(rawSearchParams)
  const result = await getCurrenciesAdmin(query)

  return (
    <>
      <SiteHeader title="Finance Currencies" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <CurrenciesTable
            query={query}
            result={result}
            currentParams={currentParams}
          />
        </div>
      </div>
    </>
  )
}
