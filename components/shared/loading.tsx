import { Loader2Icon } from "lucide-react"

import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/**
 * Shared loading primitives for route fallbacks (`loading.tsx`) and
 * in-page `<Suspense>` boundaries. Built on the `Skeleton` primitive
 * (animate-pulse) and lucide's loader (animate-spin) — do not add
 * ad-hoc spinners or skeleton markup elsewhere.
 */

/** Inline spinner for pending states (filter controls, buttons, portals). */
export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2Icon
      aria-hidden="true"
      className={cn("size-4 animate-spin text-muted-foreground", className)}
    />
  )
}

/** SiteHeader-bar skeleton (title area) for page fallbacks. */
export function HeaderBarSkeleton() {
  return (
    <header
      aria-hidden="true"
      className="flex h-(--header-height) shrink-0 items-center border-b"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4 lg:px-6">
        <Skeleton className="size-6 rounded-md" />
        <Skeleton className="h-4 w-32" />
      </div>
    </header>
  )
}

/**
 * Generic private-page fallback: SiteHeader chrome + stat cards + a large
 * content block. Used by `app/(private)/loading.tsx`.
 */
export function PageSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading…</span>
      <HeaderBarSkeleton />
      <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
        <CardGridSkeleton className="px-4 lg:px-6" />
        <Skeleton className="mx-4 h-64 lg:mx-6" />
      </div>
    </div>
  )
}

/** Grid of stat-card skeletons (dashboard stats, commerce counters). */
export function CardGridSkeleton({
  count = 4,
  className,
}: {
  count?: number
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4",
        className
      )}
    >
      {Array.from({ length: count }, (_, index) => (
        <Card key={index}>
          <CardHeader>
            <Skeleton className="h-4 w-24" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-7 w-12" />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

/** Wallet-card grid skeleton matching the finance overview layout. */
export function WalletGridSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", className)}
    >
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index}>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-3 w-44" />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

/** Chart-card skeleton matching the ViewsChart shape (title + h-36 plot). */
export function ChartSkeleton({ className }: { className?: string }) {
  return (
    <Card aria-hidden="true" className={className}>
      <CardHeader>
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-3 w-64 max-w-full" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-36 w-full" />
      </CardContent>
    </Card>
  )
}
