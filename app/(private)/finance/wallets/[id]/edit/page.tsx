import { notFound } from "next/navigation"

import { AdjustBalanceForm } from "@/components/finance/adjust-balance-form"
import { WalletActions } from "@/components/finance/wallet-actions"
import { WalletForm } from "@/components/finance/wallet-form"
import { SiteHeader } from "@/components/shared/site-header"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireFinanceFeature } from "@/lib/auth/session"
import { formatMoney, toMoneyInputValue } from "@/lib/finance/money"
import { getFinanceWalletForEdit } from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"
import { nowForInput } from "@/lib/finance/time"

export default async function EditWalletPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requireFinanceFeature()
  const scope = {
    companyId: session.companyId,
    membershipId: session.membershipId,
    userId: session.user.id,
  }
  await setupFinanceForPage(scope)
  const { id } = await params
  const wallet = await getFinanceWalletForEdit(scope, id)
  if (!wallet) notFound()

  const archived = wallet.archivedAt !== null

  return (
    <>
      <SiteHeader title="Edit Wallet" backHref="/finance/wallets" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <WalletForm
            mode="edit"
            id={wallet.id}
            hasTransactions={wallet.transactionCount > 0}
            currencyLabel={`${wallet.currency.code} — ${wallet.currency.symbol}`}
            initialValue={{
              id: wallet.id,
              name: wallet.name,
              initialBalance: toMoneyInputValue(
                wallet.initialBalance,
                wallet.currency.decimalPlaces
              ),
            }}
          />

          {archived ? (
            <Card className="max-w-2xl">
              <CardHeader>
                <CardTitle>Archived wallet</CardTitle>
                <CardDescription>
                  Restore this wallet to record adjustments or new transactions.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <AdjustBalanceForm
              walletId={wallet.id}
              walletName={wallet.name}
              currentBalanceLabel={formatMoney(wallet.balance, wallet.currency)}
              balancePlain={wallet.balance}
              decimalPlaces={wallet.currency.decimalPlaces}
              defaultOccurredAt={nowForInput()}
            />
          )}

          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Wallet actions</CardTitle>
            </CardHeader>
            <CardContent>
              <WalletActions
                walletId={wallet.id}
                name={wallet.name}
                isMain={wallet.isMain}
                archived={archived}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}
