import { Spinner } from "@/components/shared/loading"

/** Fallback for the client account portal while orders load. */
export default function Loading() {
  return (
    <div
      role="status"
      className="flex flex-1 items-center justify-center py-16"
    >
      <span className="sr-only">Loading…</span>
      <Spinner className="size-5" />
    </div>
  )
}
