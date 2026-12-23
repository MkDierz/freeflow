import {
  CardGridSkeleton,
  ChartSkeleton,
  HeaderBarSkeleton,
} from "@/components/shared/loading"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * Dashboard-specific fallback: chart card, stat cards, and placeholders for
 * the post lists — mirroring the streamed page layout to avoid pop-in.
 */
export default function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Loading…</span>
      <HeaderBarSkeleton />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
            <div className="px-4 lg:px-6">
              <ChartSkeleton />
            </div>
            <div className="flex flex-col gap-4 px-4 lg:px-6">
              <CardGridSkeleton />
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Skeleton className="h-40" />
                <Skeleton className="h-40" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
