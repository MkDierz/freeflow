import Link from "next/link"

import { OfferingsTable } from "@/components/commerce/offerings-table"
import { SiteHeader } from "@/components/shared/site-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { getOfferings, parseOfferingsQuery } from "@/lib/commerce/queries"
import { requireCommerceFeature } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export default async function AdminOfferingsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireCommerceFeature("offerings")
  const rawSearchParams = await searchParams
  const query = parseOfferingsQuery(rawSearchParams)
  const [result, settings, publishedCount] = await Promise.all([
    getOfferings(query, session.companyId),
    prisma.companyCommerceSettings.findUnique({
      where: { companyId: session.companyId },
      select: { storeVisibility: true },
    }),
    prisma.offering.count({
      where: { companyId: session.companyId, status: "PUBLISHED" },
    }),
  ])
  // Storefront hidden (no settings row yet, or explicitly disabled) while
  // published offerings exist — the shop 404s publicly with no admin hint.
  const shopHidden =
    (!settings || settings.storeVisibility === "DISABLED") && publishedCount > 0

  return (
    <>
      <SiteHeader title="Offerings" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            {shopHidden ? (
              <Alert>
                <AlertTitle>Your shop is disabled</AlertTitle>
                <AlertDescription>
                  You have {publishedCount} published{" "}
                  {publishedCount === 1 ? "offering" : "offerings"}, but
                  customers can&apos;t see them — the storefront is turned off.
                  Enable it in{" "}
                  <Link href="/admin/company" className="font-medium underline">
                    Company Settings
                  </Link>
                  .
                </AlertDescription>
              </Alert>
            ) : null}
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
