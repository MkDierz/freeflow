import type { Metadata } from "next"

import { NotFoundContent } from "@/components/shared/not-found-content"
import { PublicHeader } from "@/components/public/public-header"

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page does not exist or may have moved.",
}

/**
 * Global fallback for unmatched URLs: rendered inside the root layout only,
 * so it recreates the public chrome (header) itself. Matched public/private
 * segments use their nearer group boundaries instead.
 */
export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col">
      <PublicHeader />
      <main className="flex min-w-0 flex-1 flex-col">
        <NotFoundContent
          description="The page you're looking for doesn't exist or may have moved. Check the address, or head back to browse the latest posts."
          primaryAction={{ href: "/", label: "Back to home" }}
          secondaryAction={{ href: "/posts", label: "Browse posts" }}
        />
      </main>
    </div>
  )
}
