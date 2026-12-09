"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Trash2Icon } from "lucide-react"

import { deleteTag } from "@/lib/actions/tags"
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

export function DeleteTagButton({
  id,
  name,
  postCount,
  blockedByOtherPosts,
}: {
  id: string
  name: string
  postCount: number
  blockedByOtherPosts: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const blocked = blockedByOtherPosts

  function confirmDelete() {
    if (blocked || isPending) return
    setError(null)
    startTransition(async () => {
      const result = await deleteTag(id)
      if (!result.ok) {
        setError(result.formError ?? "Unable to delete tag.")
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
        render={
          <DropdownMenuItem variant="destructive" closeOnClick={false}>
            <Trash2Icon aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete tag?</AlertDialogTitle>
          <AlertDialogDescription>
            {blocked ? (
              <>
                <strong>{name}</strong> is used by a post that isn&apos;t yours.
                Remove it from that post first.
              </>
            ) : postCount > 0 ? (
              <>
                Permanently delete <strong>{name}</strong> and remove it from
                your posts. This cannot be undone.
              </>
            ) : (
              <>
                Permanently delete <strong>{name}</strong>. This cannot be
                undone.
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
            {isPending ? "Deleting…" : "Delete tag"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
