import Link from "next/link"
import { PlusIcon } from "lucide-react"

import { SiteHeader } from "@/components/site-header"
import { TransactionSummary } from "@/components/finance/transaction-summary"
import { WalletCard } from "@/components/finance/wallet-card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { requireSession } from "@/lib/auth-session"
import {
  getFinanceMonthlySummary,
  getFinanceWallets,
} from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"

export default async function FinanceOverviewPage() {
  const session = await requireSession()
  const setupError = await setupFinanceForPage(session.user.id)

  return (
    <>
      <SiteHeader title="Finance">
        <Button
          variant="outline"
          render={<Link href="/finance/transactions/new?mode=transfer" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          Transfer
        </Button>
        <Button
          render={<Link href="/finance/transactions/new" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Transaction
        </Button>
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          {setupError ? (
            <Alert variant="destructive">
              <AlertTitle>Finance is not set up yet</AlertTitle>
              <AlertDescription>{setupError}</AlertDescription>
            </Alert>
          ) : (
            <FinanceOverview userId={session.user.id} />
          )}
        </div>
      </div>
    </>
  )
}

async function FinanceOverview({ userId }: { userId: string }) {
  const [wallets, monthlySummary] = await Promise.all([
    getFinanceWallets(userId),
    getFinanceMonthlySummary(userId),
  ])
  const activeWallets = wallets.filter((wallet) => !wallet.archivedAt)
  const archivedWallets = wallets.filter((wallet) => wallet.archivedAt)

  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-medium">Wallets</h2>
          <div className="ml-auto flex gap-2">
            <Button
              size="sm"
              variant="outline"
              render={<Link href="/finance/categories" />}
              nativeButton={false}
            >
              Categories
            </Button>
            <Button
              size="sm"
              variant="outline"
              render={<Link href="/finance/wallets" />}
              nativeButton={false}
            >
              Manage wallets
            </Button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {activeWallets.map((wallet) => (
            <WalletCard key={wallet.id} wallet={wallet} />
          ))}
        </div>
        {archivedWallets.length ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-medium text-muted-foreground">
              Archived wallets
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {archivedWallets.map((wallet) => (
                <WalletCard key={wallet.id} wallet={wallet} />
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-medium">This month</h2>
        <TransactionSummary summaries={monthlySummary} includeAdjustments={false} />
      </section>
    </>
  )
}
