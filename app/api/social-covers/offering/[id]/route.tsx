import { ImageResponse } from "next/og"

import { coverPalette } from "@/lib/cover-palette"
import { resolveCompanyStore } from "@/lib/commerce/queries"
import { prisma } from "@/lib/db"

/**
 * Generated dev.to-style title cover for published offerings without an
 * uploaded cover image (og:image fallback). Serves only offerings on PUBLIC
 * stores — private/disabled shops 404 so offering titles never leak.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  const offering = await prisma.offering.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      status: true,
      company: { select: { slug: true } },
    },
  })
  if (!offering || offering.status !== "PUBLISHED") {
    return new Response("Not found", { status: 404 })
  }

  // PUBLIC stores only (no viewer → private stores resolve to null).
  const store = await resolveCompanyStore(offering.company.slug)
  if (!store) {
    return new Response("Not found", { status: 404 })
  }

  const { from, to } = coverPalette(`${offering.title}:${offering.id}`)
  const title = offering.title.trim()
  const fontSize = title.length > 90 ? 40 : title.length > 55 ? 50 : 60
  const storeName = store.settings?.storeDisplayName?.trim() || store.name

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: `linear-gradient(135deg, ${from}, ${to})`,
        padding: 64,
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", fontSize: 22, opacity: 0.85 }}>
        {storeName}
      </div>
      <div
        style={{
          display: "flex",
          fontSize,
          fontWeight: 700,
          lineHeight: 1.15,
          letterSpacing: "-0.02em",
        }}
      >
        {title}
      </div>
      <div style={{ display: "flex", fontSize: 22, opacity: 0.85 }}>
        Freeflow
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    }
  )
}
