"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { setUserDisabled } from "@/lib/actions/users"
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

export function UserDisabledToggle({
  id,
  name,
  email,
  disabled,
}: {
  id: string
  name: string
  email: string
  disabled: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function toggle() {
    setError(null)
    startTransition(async () => {
      const result = await setUserDisabled(id, !disabled)
      if (!result.ok) {
        setError(result.formError ?? "Unable to update user.")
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
            {disabled ? "Enable user?" : "Disable user?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {disabled ? (
              <>
                Restore access for <strong>{name || email}</strong>. They will
                need to sign in again.
              </>
            ) : (
              <>
                Disable access for <strong>{name || email}</strong>. Their
                current sessions will be revoked. Their posts, tags, and role
                assignments are kept.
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
                ? "Enable user"
                : "Disable user"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
