import Link from "next/link"

import { SiteHeader } from "@/components/shared/site-header"
import { TransactionSummary } from "@/components/finance/transaction-summary"
import { TransactionsTable } from "@/components/finance/transactions-table"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { requireFinanceFeature } from "@/lib/auth/session"
import type { FinanceScope } from "@/lib/finance/ledger"
import {
  buildVisibleCategoryTree,
  getFinanceTransactions,
  getFinanceWallets,
  getUserCategories,
  getUserFinanceTags,
  parseFinanceTransactionsQuery,
} from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"
import {
  buildTableHref,
  toURLSearchParams,
  type RawSearchParams,
} from "@/lib/table-query"

export default async function FinanceTransactionsPage({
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
  const rawSearchParams = await searchParams
  const query = parseFinanceTransactionsQuery(rawSearchParams)
  const currentParams = toURLSearchParams(rawSearchParams)
  const includeAdjustments = rawSearchParams.adjust === "1"

  return (
    <>
      <SiteHeader title="Transactions" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          {setupError ? (
            <Alert variant="destructive">
              <AlertTitle>Finance is not set up yet</AlertTitle>
              <AlertDescription>{setupError}</AlertDescription>
            </Alert>
          ) : (
            <TransactionsContent
              scope={scope}
              query={query}
              currentParams={currentParams}
              includeAdjustments={includeAdjustments}
            />
          )}
        </div>
      </div>
    </>
  )
}

async function TransactionsContent({
  scope,
  query,
  currentParams,
  includeAdjustments,
}: {
  scope: FinanceScope
  query: ReturnType<typeof parseFinanceTransactionsQuery>
  currentParams: URLSearchParams
  includeAdjustments: boolean
}) {
  const [wallets, categoryRows, tags, { result, summary }] = await Promise.all([
    getFinanceWallets(scope),
    getUserCategories(scope),
    getUserFinanceTags(scope),
    getFinanceTransactions(scope, query),
  ])

  const tree = buildVisibleCategoryTree(categoryRows)
  const categoryOptions = tree.flatMap((root) => [
    { id: root.id, label: root.displayName },
    ...root.children.map((child) => ({
      id: child.id,
      label: `${root.displayName} / ${child.displayName}`,
    })),
  ])

  const adjustHref = buildTableHref(
    "/finance/transactions",
    currentParams,
    { adjust: includeAdjustments ? null : "1" },
    { resetPage: false }
  )

  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-medium">Summary</h2>
          <div className="ml-auto flex gap-2">
            <Button
              size="sm"
              variant={includeAdjustments ? "outline" : "default"}
              render={<Link href={adjustHref} scroll={false} />}
              nativeButton={false}
            >
              Exclude adjustments from Net
            </Button>
            <Button
              size="sm"
              variant={includeAdjustments ? "default" : "outline"}
              render={<Link href={adjustHref} scroll={false} />}
              nativeButton={false}
            >
              Include adjustments in Net
            </Button>
          </div>
        </div>
        <TransactionSummary
          summaries={summary}
          includeAdjustments={includeAdjustments}
        />
      </div>

      <TransactionsTable
        query={query}
        result={result}
        currentParams={currentParams}
        options={{
          wallets: wallets.map((wallet) => ({
            id: wallet.id,
            label: wallet.archivedAt
              ? `${wallet.name} (archived)`
              : wallet.name,
          })),
          categories: categoryOptions,
          tags,
        }}
      />
    </>
  )
}
