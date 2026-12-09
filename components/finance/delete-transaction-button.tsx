"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Trash2Icon } from "lucide-react"

import { deleteTransactionAction } from "@/lib/actions/finance"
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
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"

export function DeleteTransactionButton({
  id,
  isTransfer,
}: {
  id: string
  isTransfer: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function confirmDelete() {
    if (isPending) return
    setError(null)
    startTransition(async () => {
      const result = await deleteTransactionAction(id)
      if (!result.ok) {
        setError(result.formError ?? "Unable to delete transaction.")
        return
      }
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        nativeButton={false}
        render={<DropdownMenuItem variant="destructive" closeOnClick={false} />}
      >
        <Trash2Icon aria-hidden="true" />
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isTransfer ? "Delete transfer?" : "Delete transaction?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isTransfer ? (
              <>
                Both legs of this transfer will be deleted and both wallet
                balances reversed. This cannot be undone.
              </>
            ) : (
              <>
                This transaction will be deleted and its wallet balance
                reversed. This cannot be undone.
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
            disabled={isPending}
            onClick={confirmDelete}
          >
            {isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
