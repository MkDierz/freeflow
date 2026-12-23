"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { setCompanyDisabled } from "@/lib/actions/companies"
import { Button } from "@/components/ui/button"

export function CompanyDisabledToggle({
  id,
  name,
  disabled,
}: {
  id: string
  name: string
  disabled: boolean
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function toggle() {
    if (isPending) return
    setError(null)
    startTransition(async () => {
      const result = await setCompanyDisabled(id, !disabled)
      if (!result.ok) {
        setError(result.formError ?? "Unable to update the company.")
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={toggle}
        disabled={isPending}
      >
        {isPending ? "Saving…" : disabled ? "Enable" : "Disable"}
      </Button>
      <span className="sr-only">
        {disabled ? "Enable" : "Disable"} company {name}
      </span>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
