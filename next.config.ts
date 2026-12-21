import type { NextConfig } from "next"

/**
 * Allow next/image to optimize covers stored in S3-compatible storage
 * (STORAGE_DRIVER=s3): derive host + path prefix from S3_PUBLIC_BASE_URL,
 * or from the AWS-derived virtual-hosted base when no endpoint is set.
 * Local-driver covers are same-origin (/uploads/...) and need no pattern.
 */
function s3ImagePattern() {
  const bucket = process.env.S3_BUCKET?.trim()
  const region = process.env.S3_REGION?.trim() || "us-east-1"
  const base =
    process.env.S3_PUBLIC_BASE_URL?.trim() ||
    (bucket ? `https://${bucket}.s3.${region}.amazonaws.com` : "")
  if (!base) return null
  try {
    const url = new URL(base)
    return {
      protocol:
        url.protocol === "http:" ? ("http" as const) : ("https" as const),
      hostname: url.hostname,
      pathname: `${url.pathname.replace(/\/+$/, "")}/**`,
    }
  } catch {
    return null
  }
}

const s3Pattern = s3ImagePattern()

const nextConfig: NextConfig = {
  // Legacy names: the canonical term is "posts". Old /blog and
  // /admin/blogs URLs redirect permanently (query string preserved).
  async redirects() {
    return [
      { source: "/blog", destination: "/posts", permanent: true },
      {
        source: "/blog/:path*",
        destination: "/posts/:path*",
        permanent: true,
      },
      { source: "/admin/blogs", destination: "/admin/posts", permanent: true },
      {
        source: "/admin/blogs/:path*",
        destination: "/admin/posts/:path*",
        permanent: true,
      },
    ]
  },
  htmlLimitedBots: /.*/,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "placehold.co",
        pathname: "/**",
      },
      ...(s3Pattern ? [s3Pattern] : []),
    ],
  },
}

export default nextConfig
