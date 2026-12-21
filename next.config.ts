import type { NextConfig } from "next"

/**
 * Allow next/image to optimize covers uploaded to the Supabase Storage
 * bucket (STORAGE_DRIVER=supabase). Local-driver covers are same-origin
 * (/uploads/...) and need no pattern.
 */
function supabaseImagePattern() {
  const raw = process.env.SUPABASE_STORAGE_URL?.trim()
  if (!raw) return null
  try {
    const { hostname } = new URL(raw)
    return {
      protocol: "https" as const,
      hostname,
      pathname: "/storage/v1/object/public/**",
    }
  } catch {
    return null
  }
}

const supabasePattern = supabaseImagePattern()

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
      ...(supabasePattern ? [supabasePattern] : []),
    ],
  },
}

export default nextConfig
