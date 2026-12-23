import { PageSkeleton } from "@/components/shared/loading"

/**
 * Instant fallback for every private page/navigation: the sidebar layout
 * stays interactive while the page content streams in.
 */
export default function Loading() {
  return <PageSkeleton />
}
