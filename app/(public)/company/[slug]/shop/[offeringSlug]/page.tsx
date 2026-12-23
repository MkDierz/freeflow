import type { Metadata } from "next"
import { headers } from "next/headers"
import Link from "next/link"
import { notFound } from "next/navigation"

import { ClientBookingForm } from "@/components/commerce/client-booking-form"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { auth } from "@/lib/auth/server"
import { sanitizeRichText } from "@/lib/content"
import {
  getPublicOffering,
  resolveCompanyStore,
  storeDisplayName,
} from "@/lib/commerce/queries"
import { coverGradient, socialCoverUrl } from "@/lib/cover-palette"
import { formatMoney } from "@/lib/finance/money"
import { ArticleJsonLd } from "@/components/seo/article-json-ld"
import { absoluteUrl, getSiteUrl } from "@/lib/site"

type PageProps = {
  params: Promise<{ slug: string; offeringSlug: string }>
}

async function viewerId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user.id ?? null
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug, offeringSlug } = await params
  const store = await resolveCompanyStore(slug, await viewerId())
  if (!store) return {}
  const offering = await getPublicOffering(store.id, offeringSlug)
  if (!offering) return {}
  const isPublic = store.settings?.storeVisibility === "PUBLIC"
  return {
    title: { absolute: `${offering.title} — ${storeDisplayName(store)}` },
    description: offering.summary,
    alternates: {
      canonical: `/company/${store.slug}/shop/${offering.slug}`,
    },
    robots: { index: isPublic, follow: isPublic },
    openGraph: {
      title: offering.title,
      description: offering.summary,
      type: "website",
      images: [
        {
          url: offering.coverImage
            ? absoluteUrl(offering.coverImage)
            : socialCoverUrl("offering", offering.id, offering.updatedAt),
        },
      ],
    },
  }
}

export default async function OfferingPage({ params }: PageProps) {
  const { slug, offeringSlug } = await params
  const userId = await viewerId()
  const store = await resolveCompanyStore(slug, userId)
  if (!store) notFound()
  const offering = await getPublicOffering(store.id, offeringSlug)
  if (!offering) notFound()

  const displayName = storeDisplayName(store)
  const priceLabel = formatMoney(offering.price, offering.currency)
  const canonical = `${getSiteUrl()}/company/${store.slug}/shop/${offering.slug}`
  const coverUrl = offering.coverImage
    ? absoluteUrl(offering.coverImage)
    : socialCoverUrl("offering", offering.id, offering.updatedAt)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": offering.type === "SERVICE" ? "Service" : "Product",
    name: offering.title,
    description: offering.summary,
    url: canonical,
    image: [coverUrl],
    offers: {
      "@type": "Offer",
      priceCurrency: offering.currency.code,
      price: offering.price,
      availability: "https://schema.org/InStock",
      url: canonical,
    },
    provider: { "@type": "Organization", name: displayName },
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10 md:py-12 lg:px-6">
      <ArticleJsonLd data={jsonLd} />
      <Link
        href={`/company/${store.slug}/shop`}
        className="text-sm font-medium hover:underline"
      >
        ← Back to {displayName} shop
      </Link>

      {offering.coverImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={offering.coverImage}
          alt={offering.coverImageAlt ?? ""}
          className="aspect-video w-full rounded-xl object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="aspect-video w-full rounded-xl"
          style={{
            background: coverGradient(`${offering.title}:${offering.id}`),
          }}
        />
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{offering.type}</Badge>
          <span className="text-xl font-semibold">{priceLabel}</span>
          <span className="text-sm text-muted-foreground">
            {offering.processingTimeLabel ??
              (offering.processingTimeDays > 0
                ? `Processing ~${offering.processingTimeDays} days`
                : "Made to order")}
          </span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          {offering.title}
        </h1>
        <p className="text-lg text-muted-foreground">{offering.summary}</p>
      </div>

      <div
        className="prose-sm max-w-none [&_a]:underline"
        dangerouslySetInnerHTML={{
          __html: sanitizeRichText(offering.description),
        }}
      />

      {offering.components.length ? (
        <div className="rounded-xl border p-4">
          <p className="font-medium">This bundle includes</p>
          <ul className="mt-2 list-disc ps-5 text-sm text-muted-foreground">
            {offering.components.map((c, i) => (
              <li key={i}>
                {c.name}
                {c.quantity > 1 ? ` × ${c.quantity}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {offering.clientSteps.length ? (
        <div className="rounded-xl border p-4">
          <p className="font-medium">How it works</p>
          <ol className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
            {offering.clientSteps.map((step, i) => (
              <li key={i}>
                {i + 1}. {step}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="rounded-xl border p-4">
        {userId ? (
          <ClientBookingForm offeringId={offering.id} />
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="font-medium">Ready to order?</p>
            <p className="text-sm text-muted-foreground">
              Log in (or create an account) to book — you can track the workflow
              and payments from your orders page.
            </p>
            <Button
              render={
                <Link
                  href={`/login?next=${encodeURIComponent(`/company/${store.slug}/shop/${offering.slug}`)}`}
                />
              }
              nativeButton={false}
            >
              Login to book
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
