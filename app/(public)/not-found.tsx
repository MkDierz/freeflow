import type { Metadata } from "next"

import { NotFoundContent } from "@/components/shared/not-found-content"

export const metadata: Metadata = {
  title: "Page not found",
  description: "This post does not exist or is not published.",
}

/**
 * Public-segment 404 (e.g. missing/draft `/post/[slug]`): renders inside
 * the public layout, so the public header is already present.
 */
export default function PublicNotFound() {
  return (
    <NotFoundContent
      description="This post doesn't exist, isn't published yet, or the address has changed."
      primaryAction={{ href: "/posts", label: "Browse posts" }}
      secondaryAction={{ href: "/", label: "Back to home" }}
    />
  )
}
