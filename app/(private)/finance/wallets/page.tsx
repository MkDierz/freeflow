import Link from "next/link"
import { PlusIcon } from "lucide-react"

import { SiteHeader } from "@/components/shared/site-header"
import { WalletCard } from "@/components/finance/wallet-card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { requireFinanceFeature } from "@/lib/auth/session"
import { getFinanceWallets } from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"

export default async function FinanceWalletsPage() {
  const session = await requireFinanceFeature()
  const scope = {
    companyId: session.companyId,
    membershipId: session.membershipId,
    userId: session.user.id,
  }
  const setupError = await setupFinanceForPage(scope)
  const wallets = setupError ? [] : await getFinanceWallets(scope)
  const activeWallets = wallets.filter((wallet) => !wallet.archivedAt)
  const archivedWallets = wallets.filter((wallet) => wallet.archivedAt)

  return (
    <>
      <SiteHeader title="Wallets">
        <Button
          render={<Link href="/finance/wallets/new" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Wallet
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
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {activeWallets.map((wallet) => (
                  <WalletCard key={wallet.id} wallet={wallet} />
                ))}
              </div>
              {archivedWallets.length ? (
                <>
                  <h2 className="text-base font-medium text-muted-foreground">
                    Archived
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {archivedWallets.map((wallet) => (
                      <WalletCard key={wallet.id} wallet={wallet} />
                    ))}
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  )
}
