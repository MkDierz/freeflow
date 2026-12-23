"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { deleteRole } from "@/lib/actions/roles"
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

export function DeleteRoleButton({
  id,
  name,
  userCount,
}: {
  id: string
  name: string
  userCount: number
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const blocked = userCount > 0

  function confirmDelete() {
    if (blocked || isPending) return
    setError(null)
    startTransition(async () => {
      const result = await deleteRole(id)
      if (!result.ok) {
        setError(result.formError ?? "Unable to delete role.")
        return
      }
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={<Button variant="destructive" size="sm" disabled={blocked} />}
      >
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete role?</AlertDialogTitle>
          <AlertDialogDescription>
            {blocked ? (
              <>
                <strong>{name}</strong> is assigned to {userCount} user
                {userCount === 1 ? "" : "s"}. Remove it from those users first.
              </>
            ) : (
              <>
                Permanently delete <strong>{name}</strong>. Feature mappings
                will be removed. This cannot be undone.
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
            variant="destructive"
            disabled={blocked || isPending}
            onClick={confirmDelete}
          >
            {isPending ? "Deleting…" : "Delete role"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
