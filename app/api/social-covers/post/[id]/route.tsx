import { ImageResponse } from "next/og"

import { coverPalette } from "@/lib/cover-palette"
import { resolveCompanyBlog } from "@/lib/companies/blog"
import { prisma } from "@/lib/db"

/**
 * Generated dev.to-style title cover for published posts without an
 * uploaded cover image (og:image / JSON-LD fallback). Serves only posts on
 * PUBLIC company blogs — private/disabled blogs 404 so titles never leak.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  const post = await prisma.post.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      published: true,
      company: { select: { slug: true } },
    },
  })
  if (!post || !post.published) {
    return new Response("Not found", { status: 404 })
  }

  const company = await resolveCompanyBlog(post.company.slug)
  if (!company) {
    return new Response("Not found", { status: 404 })
  }

  const { from, to } = coverPalette(`${post.title}:${post.id}`)
  const title = post.title.trim()
  const fontSize = title.length > 90 ? 40 : title.length > 55 ? 50 : 60
  const publisher = company.blogDisplayName?.trim() || company.name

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
        {publisher}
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
