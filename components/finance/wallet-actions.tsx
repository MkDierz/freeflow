"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import {
  setMainWalletAction,
  setWalletArchivedAction,
} from "@/lib/actions/finance"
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

export function WalletActions({
  walletId,
  name,
  isMain,
  archived,
}: {
  walletId: string
  name: string
  isMain: boolean
  archived: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function run(action: () => Promise<{ ok: boolean; formError?: string }>) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (!result.ok) {
        setError(result.formError ?? "Something went wrong. Please try again.")
        return
      }
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {!isMain && !archived ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => run(() => setMainWalletAction(walletId))}
          >
            Set main
          </Button>
        ) : null}

        {archived ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => run(() => setWalletArchivedAction(walletId, false))}
          >
            Restore
          </Button>
        ) : !isMain ? (
          <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger
              nativeButton={false}
              render={<Button type="button" variant="outline" size="sm" />}
            >
              Archive
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Archive wallet?</AlertDialogTitle>
                <AlertDialogDescription>
                  <strong>{name}</strong> will be hidden from pickers and cannot
                  receive new transactions. Its history and balance are kept,
                  and it can be restored later.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  disabled={isPending}
                  onClick={() =>
                    run(() => setWalletArchivedAction(walletId, true))
                  }
                >
                  {isPending ? "Archiving…" : "Archive wallet"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
      {isMain && !archived ? (
        <p className="text-xs text-muted-foreground">
          Main wallets cannot be archived. Promote another wallet first.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
