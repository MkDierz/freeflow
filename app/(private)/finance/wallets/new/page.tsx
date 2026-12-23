import { SiteHeader } from "@/components/shared/site-header"
import { WalletForm } from "@/components/finance/wallet-form"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { requireFinanceFeature } from "@/lib/auth/session"
import { getActiveCurrencies, getFinanceWallets } from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"

export default async function NewWalletPage() {
  const session = await requireFinanceFeature()
  const scope = {
    companyId: session.companyId,
    membershipId: session.membershipId,
    userId: session.user.id,
  }
  const setupError = await setupFinanceForPage(scope)
  const [currencies, wallets] = setupError
    ? [[], []]
    : await Promise.all([getActiveCurrencies(), getFinanceWallets(scope)])

  return (
    <>
      <SiteHeader title="New Wallet" backHref="/finance/wallets" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          {setupError ? (
            <Alert variant="destructive">
              <AlertTitle>Finance is not set up yet</AlertTitle>
              <AlertDescription>{setupError}</AlertDescription>
            </Alert>
          ) : currencies.length === 0 ? (
            <Alert>
              <AlertTitle>No active currencies</AlertTitle>
              <AlertDescription>
                Ask an administrator to activate a currency before creating a
                wallet.
              </AlertDescription>
            </Alert>
          ) : (
            <WalletForm
              mode="create"
              currencies={currencies}
              hasMain={wallets.some((wallet) => wallet.isMain)}
              initialValue={{
                currencyId: currencies[0]?.id ?? "",
                initialBalance: "0",
              }}
            />
          )}
        </div>
      </div>
    </>
  )
}
