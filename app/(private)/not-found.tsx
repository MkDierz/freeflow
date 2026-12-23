import type { Metadata } from "next"

import { NotFoundContent } from "@/components/shared/not-found-content"
import { SiteHeader } from "@/components/shared/site-header"

export const metadata: Metadata = {
  title: "Not found",
  description: "This page or record does not exist.",
}

/**
 * Private-segment 404 (e.g. edit pages for records that don't exist or
 * aren't yours): renders inside the private layout with the sidebar, so it
 * adds its own page header like other private pages.
 */
export default function PrivateNotFound() {
  return (
    <>
      <SiteHeader title="Not Found" />
      <div className="flex flex-1 flex-col">
        <NotFoundContent
          description="This page or record doesn't exist — it may have been deleted, or it isn't accessible with your account."
          primaryAction={{ href: "/dashboard", label: "Go to dashboard" }}
          secondaryAction={{ href: "/finance", label: "Go to finance" }}
        />
      </div>
    </>
  )
}
