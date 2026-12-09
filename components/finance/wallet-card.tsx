import Link from "next/link"
import { PencilIcon } from "lucide-react"

import { WalletActions } from "@/components/finance/wallet-actions"
import { formatMoney } from "@/lib/finance/money"
import type { FinanceWalletRow } from "@/lib/finance/queries"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export function WalletCard({ wallet }: { wallet: FinanceWalletRow }) {
  const archived = wallet.archivedAt !== null
  return (
    <Card className={archived ? "opacity-70" : undefined}>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>{wallet.name}</CardTitle>
          {wallet.isMain ? <Badge>Main</Badge> : null}
          {archived ? <Badge variant="outline">Archived</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-2xl font-semibold tabular-nums">
          {formatMoney(wallet.balance, wallet.currency)}
        </p>
        <p className="text-sm text-muted-foreground">
          {wallet.currency.code} · initial{" "}
          {formatMoney(wallet.initialBalance, wallet.currency)} ·{" "}
          {wallet.transactionCount} transaction
          {wallet.transactionCount === 1 ? "" : "s"}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/finance/transactions?wallet=${wallet.id}`} />}
            nativeButton={false}
          >
            Transactions
          </Button>
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/finance/wallets/${wallet.id}/edit`} />}
            nativeButton={false}
          >
            <PencilIcon aria-hidden="true" data-icon="inline-start" />
            Edit
          </Button>
        </div>
        <WalletActions
          walletId={wallet.id}
          name={wallet.name}
          isMain={wallet.isMain}
          archived={archived}
        />
      </CardContent>
    </Card>
  )
}
