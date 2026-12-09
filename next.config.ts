import type { NextConfig } from "next"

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
    ],
  },
}

export default nextConfig
