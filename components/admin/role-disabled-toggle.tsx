"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { setRoleDisabled } from "@/lib/actions/roles"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

export function RoleDisabledToggle({
  id,
  name,
  disabled,
}: {
  id: string
  name: string
  disabled: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function toggle() {
    setError(null)
    startTransition(async () => {
      const result = await setRoleDisabled(id, !disabled)
      if (!result.ok) {
        setError(result.formError ?? "Unable to update role.")
        return
      }
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>
        {disabled ? "Enable" : "Disable"}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {disabled ? "Enable role?" : "Disable role?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {disabled ? (
              <>
                Restore permissions mapped to <strong>{name}</strong>.
              </>
            ) : (
              <>
                Temporarily remove permissions granted by{" "}
                <strong>{name}</strong>. Existing user + feature links are
                preserved.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={disabled ? "default" : "destructive"}
            disabled={isPending}
            onClick={toggle}
          >
            {isPending
              ? "Updating…"
              : disabled
                ? "Enable role"
                : "Disable role"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
