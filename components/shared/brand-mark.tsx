import Link from "next/link"

export function BrandMark() {
  return (
    <Link
      href="/dashboard"
      aria-label="Freeflow home"
      className="flex items-center gap-2.5 rounded-md px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary/70 text-sm font-bold text-primary-foreground shadow-xs">
        F
      </span>
      <span className="truncate text-base font-semibold tracking-tight">
        Freeflow
      </span>
    </Link>
  )
}
