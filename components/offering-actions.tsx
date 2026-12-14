"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"

import { setOfferingStatusAction } from "@/lib/actions/commerce"
import { Button } from "@/components/ui/button"

export function OfferingStatusActions({
  id,
  status,
}: {
  id: string
  status: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  function setStatus(next: "PUBLISHED" | "DRAFT" | "ARCHIVED") {
    startTransition(async () => {
      const result = await setOfferingStatusAction(id, next)
      if (result.ok) router.refresh()
    })
  }
  return (
    <div className="flex items-center gap-2">
      {status !== "PUBLISHED" ? (
        <Button
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => setStatus("PUBLISHED")}
        >
          Publish
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => setStatus("DRAFT")}
        >
          Unpublish
        </Button>
      )}
      {status !== "ARCHIVED" ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={() => setStatus("ARCHIVED")}
        >
          Archive
        </Button>
      ) : null}
    </div>
  )
}
