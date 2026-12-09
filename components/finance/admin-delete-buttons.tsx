"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Trash2Icon } from "lucide-react"

import {
  deleteCurrencyAction,
  deleteMasterCategoryAction,
  deleteMasterFinanceTagAction,
} from "@/lib/actions/finance-admin"
import type { FinanceActionResult } from "@/lib/finance/mutations"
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

function DeleteReferenceButton({
  id,
  title,
  description,
  action,
}: {
  id: string
  title: string
  description: string
  action: (id: string) => Promise<FinanceActionResult>
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function confirmDelete() {
    if (isPending) return
    setError(null)
    startTransition(async () => {
      const result = await action(id)
      if (!result.ok) {
        setError(result.formError ?? "Unable to delete.")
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
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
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

export function DeleteCurrencyButton({
  id,
  code,
}: {
  id: string
  code: string
}) {
  return (
    <DeleteReferenceButton
      id={id}
      title={`Delete ${code}?`}
      description={`Permanently delete the ${code} currency. Currencies used by wallets cannot be deleted and must be deactivated instead.`}
      action={deleteCurrencyAction}
    />
  )
}

export function DeleteMasterCategoryButton({
  id,
  displayName,
}: {
  id: string
  displayName: string
}) {
  return (
    <DeleteReferenceButton
      id={id}
      title={`Delete ${displayName}?`}
      description={`${displayName} will be removed from every user's category list. Categories with subcategories or transactions cannot be deleted.`}
      action={deleteMasterCategoryAction}
    />
  )
}

export function DeleteMasterFinanceTagButton({
  id,
  slug,
}: {
  id: string
  slug: string
}) {
  return (
    <DeleteReferenceButton
      id={id}
      title={`Delete ${slug}?`}
      description={`${slug} will be removed from every user's tag list. Tags used by transactions cannot be deleted.`}
      action={deleteMasterFinanceTagAction}
    />
  )
}
