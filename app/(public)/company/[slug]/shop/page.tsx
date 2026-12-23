import type { Metadata } from "next"
import { headers } from "next/headers"
import Link from "next/link"
import { notFound } from "next/navigation"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { auth } from "@/lib/auth/server"
import {
  getPublicOfferings,
  resolveCompanyStore,
  storeDisplayName,
} from "@/lib/commerce/queries"
import { formatMoney } from "@/lib/finance/money"
import { readEnum, readString, type RawSearchParams } from "@/lib/table-query"

type PageProps = {
  params: Promise<{ slug: string }>
  searchParams: Promise<RawSearchParams>
}

async function viewerId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user.id ?? null
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params
  const store = await resolveCompanyStore(slug, await viewerId())
  if (!store) return {}
  const isPublic = store.settings?.storeVisibility === "PUBLIC"
  return {
    title: { absolute: `${storeDisplayName(store)} — Shop` },
    description:
      store.settings?.storeDescription ||
      `Products and services from ${storeDisplayName(store)}.`,
    alternates: { canonical: `/company/${store.slug}/shop` },
    robots: { index: isPublic, follow: isPublic },
  }
}

export default async function CompanyShopPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params
  const store = await resolveCompanyStore(slug, await viewerId())
  if (!store) notFound()

  const raw = await searchParams
  const query = readString(raw, "query", "", 120)
  const type = readEnum(
    raw,
    "type",
    ["all", "PRODUCT", "SERVICE", "BUNDLE"] as const,
    "all"
  )
  const offerings = await getPublicOfferings(store.id, query, type)
  const displayName = storeDisplayName(store)
  const selectClass =
    "flex h-9 rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 md:py-12 lg:px-6">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
          {store.settings?.storeVisibility === "PRIVATE"
            ? "Private shop"
            : "Shop"}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          {displayName}
        </h1>
        {store.settings?.storeDescription ? (
          <p className="max-w-2xl text-muted-foreground">
            {store.settings.storeDescription}
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          <p className="text-muted-foreground">
            {offerings.length}{" "}
            {offerings.length === 1 ? "offering" : "offerings"}
          </p>
          <Link
            href={`/company/${store.slug}`}
            className="text-sm font-medium hover:underline"
          >
            Read our blog
          </Link>
        </div>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Search
          <input
            name="query"
            defaultValue={query}
            placeholder="Search offerings…"
            className="h-9 w-64 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Type
          <select name="type" defaultValue={type} className={selectClass}>
            <option value="all">All types</option>
            <option value="PRODUCT">Products</option>
            <option value="SERVICE">Services</option>
            <option value="BUNDLE">Bundles</option>
          </select>
        </label>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {offerings.length ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {offerings.map((offering) => (
            <Link
              key={offering.id}
              href={`/company/${store.slug}/shop/${offering.slug}`}
              className="flex flex-col gap-3 rounded-xl border p-4 hover:bg-accent/40"
            >
              {offering.coverImage ? (
                // Existing remotePatterns only allow placehold.co; a plain
                // img keeps other absolute cover URLs working here.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={offering.coverImage}
                  alt={offering.coverImageAlt ?? ""}
                  className="aspect-video w-full rounded-lg object-cover"
                />
              ) : (
                <div className="flex aspect-video w-full items-center justify-center rounded-lg bg-muted text-4xl font-semibold text-muted-foreground">
                  {offering.title.charAt(0)}
                </div>
              )}
              <div className="flex items-center gap-2">
                <Badge variant="outline">{offering.type}</Badge>
                {offering.isFeatured ? <Badge>Featured</Badge> : null}
              </div>
              <p className="font-semibold">{offering.title}</p>
              <p className="line-clamp-2 text-sm text-muted-foreground">
                {offering.summary}
              </p>
              <p className="mt-auto font-medium">
                {formatMoney(offering.price, offering.currency)}
                {offering.processingTimeLabel
                  ? ` · ${offering.processingTimeLabel}`
                  : offering.processingTimeDays > 0
                    ? ` · ~${offering.processingTimeDays} days`
                    : ""}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
          <p className="font-medium">Nothing for sale right now</p>
          <p className="text-sm text-muted-foreground">
            Check back soon, or try a different search.
          </p>
        </div>
      )}
    </div>
  )
}
