import { notFound } from "next/navigation"

import {
  TransactionForm,
  type TransactionFormInitialValue,
} from "@/components/finance/transaction-form"
import { SiteHeader } from "@/components/shared/site-header"
import { Badge } from "@/components/ui/badge"
import { requireFinanceFeature } from "@/lib/auth/session"
import { toMoneyInputValue } from "@/lib/finance/money"
import {
  buildVisibleCategoryTree,
  getFinanceTransactionForEdit,
  getFinanceWallets,
  getUserCategories,
} from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"
import { formatInstantForInput } from "@/lib/finance/time"

export default async function EditTransactionPage({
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

  const [transaction, wallets, categoryRows] = await Promise.all([
    getFinanceTransactionForEdit(scope, id),
    getFinanceWallets(scope),
    getUserCategories(scope),
  ])
  if (!transaction) notFound()

  const tree = buildVisibleCategoryTree(categoryRows)
  const categories = tree.flatMap((root) => [
    { id: root.id, label: root.displayName },
    ...root.children.map((child) => ({
      id: child.id,
      label: `${root.displayName} / ${child.displayName}`,
    })),
  ])
  // The transaction's current category may be hidden for this user; keep it
  // selectable so editing other fields does not silently change it.
  if (
    transaction.categoryId &&
    !categories.some((category) => category.id === transaction.categoryId)
  ) {
    categories.push({
      id: transaction.categoryId,
      label: transaction.categoryName,
    })
  }

  const initialValue: TransactionFormInitialValue = {
    id: transaction.id,
    kind: transaction.kind,
    type:
      transaction.type === "INCOME" || transaction.type === "EXPENSE"
        ? transaction.type
        : undefined,
    walletId: transaction.walletId,
    amount: toMoneyInputValue(
      transaction.amount,
      transaction.currency.decimalPlaces
    ),
    categoryId: transaction.categoryId,
    note: transaction.note ?? "",
    occurredAt: formatInstantForInput(new Date(transaction.occurredAt)),
    tags: transaction.tags.join(", "),
  }

  if (transaction.transfer) {
    initialValue.sourceWalletId = transaction.transfer.sourceWalletId
    initialValue.destinationWalletId = transaction.transfer.destinationWalletId
    initialValue.sourceAmount = toMoneyInputValue(
      transaction.transfer.sourceAmount,
      transaction.transfer.sourceCurrency.decimalPlaces
    )
    initialValue.destinationAmount = toMoneyInputValue(
      transaction.transfer.destinationAmount,
      transaction.transfer.destinationCurrency.decimalPlaces
    )
    initialValue.sourceWalletLabel = `${transaction.transfer.sourceWalletName} (${transaction.transfer.sourceCurrency.code})`
    initialValue.destinationWalletLabel = `${transaction.transfer.destinationWalletName} (${transaction.transfer.destinationCurrency.code})`
  }
  if (transaction.kind === "adjustment") {
    initialValue.frozenWalletLabel = `${transaction.walletName} (${transaction.currency.code})`
    initialValue.frozenCategoryLabel = transaction.categoryName
  }

  return (
    <>
      <SiteHeader title="Edit Transaction" backHref="/finance/transactions">
        <Badge variant="secondary" className="h-7">
          {transaction.type}
        </Badge>
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <TransactionForm
            mode="edit"
            id={transaction.id}
            initialValue={initialValue}
            wallets={wallets.map((wallet) => ({
              id: wallet.id,
              label: `${wallet.name} (${wallet.currency.code})${
                wallet.archivedAt ? " (archived)" : ""
              }`,
              currencyCode: wallet.currency.code,
              decimalPlaces: wallet.currency.decimalPlaces,
            }))}
            categories={categories}
            rootCategories={tree.map((root) => ({
              id: root.id,
              label: root.displayName,
            }))}
          />
        </div>
      </div>
    </>
  )
}
