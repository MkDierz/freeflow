import { OfferingsTable } from "@/components/offerings-table"
import { SiteHeader } from "@/components/site-header"
import { requireCommerceFeature } from "@/lib/auth-session"
import { getOfferings, parseOfferingsQuery } from "@/lib/commerce/queries"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export default async function AdminOfferingsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireCommerceFeature("offerings")
  const rawSearchParams = await searchParams
  const query = parseOfferingsQuery(rawSearchParams)
  const result = await getOfferings(query, session.companyId)

  return (
    <>
      <SiteHeader title="Offerings" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <OfferingsTable
              query={query}
              result={result}
              currentParams={toURLSearchParams(rawSearchParams)}
            />
          </div>
        </div>
      </div>
    </>
  )
}
