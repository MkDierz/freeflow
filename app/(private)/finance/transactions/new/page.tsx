import Link from "next/link"

import { TransactionForm } from "@/components/finance/transaction-form"
import { SiteHeader } from "@/components/shared/site-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { requireFinanceFeature } from "@/lib/auth/session"
import {
  buildVisibleCategoryTree,
  getFinanceWallets,
  getUserCategories,
} from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"
import { nowForInput } from "@/lib/finance/time"
import type { RawSearchParams } from "@/lib/table-query"

export default async function NewTransactionPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireFinanceFeature()
  const scope = {
    companyId: session.companyId,
    membershipId: session.membershipId,
    userId: session.user.id,
  }
  const setupError = await setupFinanceForPage(scope)
  const query = await searchParams
  const defaultMode = query.mode === "transfer" ? "transfer" : "single"

  const wallets = setupError
    ? []
    : (await getFinanceWallets(scope)).filter((wallet) => !wallet.archivedAt)
  const categoryRows = setupError ? [] : await getUserCategories(scope)
  const tree = buildVisibleCategoryTree(categoryRows)

  return (
    <>
      <SiteHeader title="New Transaction" backHref="/finance/transactions" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          {setupError ? (
            <Alert variant="destructive">
              <AlertTitle>Finance is not set up yet</AlertTitle>
              <AlertDescription>{setupError}</AlertDescription>
            </Alert>
          ) : wallets.length === 0 ? (
            <Alert>
              <AlertTitle>No active wallets</AlertTitle>
              <AlertDescription>
                Create a wallet before recording transactions.
              </AlertDescription>
              <Button
                size="sm"
                className="mt-2"
                render={<Link href="/finance/wallets/new" />}
                nativeButton={false}
              >
                New Wallet
              </Button>
            </Alert>
          ) : (
            <TransactionForm
              mode="create"
              defaultMode={defaultMode}
              wallets={wallets.map((wallet) => ({
                id: wallet.id,
                label: `${wallet.name} (${wallet.currency.code})`,
                currencyCode: wallet.currency.code,
                decimalPlaces: wallet.currency.decimalPlaces,
              }))}
              categories={tree.flatMap((root) => [
                { id: root.id, label: root.displayName },
                ...root.children.map((child) => ({
                  id: child.id,
                  label: `${root.displayName} / ${child.displayName}`,
                })),
              ])}
              rootCategories={tree.map((root) => ({
                id: root.id,
                label: root.displayName,
              }))}
              initialValue={{ occurredAt: nowForInput() }}
            />
          )}
        </div>
      </div>
    </>
  )
}
