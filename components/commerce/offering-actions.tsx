"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Trash2Icon } from "lucide-react"

import {
  deleteOfferingAction,
  setOfferingStatusAction,
} from "@/lib/actions/commerce"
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

export function OfferingStatusActions({
  id,
  status,
  orderCount = 0,
}: {
  id: string
  status: string
  orderCount?: number
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function setStatus(next: "PUBLISHED" | "DRAFT" | "ARCHIVED") {
    startTransition(async () => {
      const result = await setOfferingStatusAction(id, next)
      if (result.ok) router.refresh()
    })
  }

  function confirmDelete() {
    setError(null)
    startTransition(async () => {
      const result = await deleteOfferingAction(id)
      if (!result.ok) {
        setError(result.formError ?? "Unable to delete offering.")
        return
      }
      setConfirmOpen(false)
      router.refresh()
    })
  }

  const hasOrders = orderCount > 0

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
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogTrigger
          render={
            <Button
              size="sm"
              variant="ghost"
              disabled={isPending || hasOrders}
              title={
                hasOrders
                  ? "Offerings with orders can only be archived."
                  : undefined
              }
            >
              <Trash2Icon aria-hidden="true" data-icon="inline-start" />
              Delete
            </Button>
          }
        />
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete offering?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the offering, its workflow definition,
              and its uploaded cover image. This cannot be undone.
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
              {isPending ? "Deleting…" : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
