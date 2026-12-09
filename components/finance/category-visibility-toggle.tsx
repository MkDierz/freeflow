"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { setCategoryHiddenAction } from "@/lib/actions/finance"
import { Button } from "@/components/ui/button"

export function CategoryVisibilityToggle({
  categoryId,
  hidden,
  isReserved,
}: {
  categoryId: string
  hidden: boolean
  isReserved: boolean
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  if (isReserved && !hidden) {
    return (
      <span className="text-xs text-muted-foreground">
        Required for system flows
      </span>
    )
  }

  function toggle() {
    setError(null)
    startTransition(async () => {
      const result = await setCategoryHiddenAction(categoryId, !hidden)
      if (!result.ok) {
        setError(result.formError ?? "Something went wrong.")
        return
      }
      router.refresh()
    })
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={toggle}
      >
        {hidden ? "Unhide" : "Hide"}
      </Button>
      {error ? (
        <span
          role="alert"
          className="max-w-48 text-right text-xs text-destructive"
        >
          {error}
        </span>
      ) : null}
    </span>
  )
}
