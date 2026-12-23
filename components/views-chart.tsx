import Link from "next/link"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ANALYTICS_RANGES, type DailyViewsResult } from "@/lib/analytics/views"
import { cn } from "@/lib/utils"

function formatDay(dateKey: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateKey}T00:00:00Z`))
}

export function ViewsChart({
  title,
  data,
  basePath,
}: {
  title: string
  data: DailyViewsResult
  basePath: string
}) {
  const max = Math.max(
    1,
    ...data.days.map((day) => Math.max(day.views, day.uniqueViews))
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {data.totalViews} views · {data.totalUniqueViews} unique visitors in
          the last {data.range} days ({data.timeZone})
        </CardDescription>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {ANALYTICS_RANGES.map((range) => (
            <Button
              key={range}
              render={<Link href={`${basePath}?range=${range}`} />}
              nativeButton={false}
              size="sm"
              variant={range === data.range ? "default" : "outline"}
            >
              {range}d
            </Button>
          ))}
          <span className="ml-auto flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary/25" aria-hidden />
              Views
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary" aria-hidden />
              Unique visitors
            </span>
          </span>
        </div>
      </CardHeader>
      <CardContent>
        {data.totalViews === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            No views recorded in this range yet. Daily stats start collecting
            when this deploys.
          </p>
        ) : (
          <>
            <div
              className="flex h-36 items-end gap-[2px] overflow-x-auto"
              role="img"
              aria-label={`${data.totalViews} views and ${data.totalUniqueViews} unique visitors over the last ${data.range} days`}
            >
              {data.days.map((day) => {
                const heightPct =
                  (Math.max(day.views, day.uniqueViews) / max) * 100
                const uniquePct =
                  day.views > 0 ? (day.uniqueViews / day.views) * 100 : 0
                return (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.views} views, ${day.uniqueViews} unique`}
                    className="flex h-full min-w-[6px] flex-1 flex-col justify-end"
                  >
                    <div
                      className="relative w-full overflow-hidden rounded-t-sm bg-primary/25"
                      style={{ height: `${heightPct}%` }}
                    >
                      <div
                        className={cn(
                          "absolute inset-x-0 bottom-0 bg-primary",
                          uniquePct === 0 && "opacity-0"
                        )}
                        style={{ height: `${uniquePct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="flex justify-between pt-2 text-xs text-muted-foreground">
              <span>{formatDay(data.days[0].date)}</span>
              <span>{formatDay(data.days[data.days.length - 1].date)}</span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
