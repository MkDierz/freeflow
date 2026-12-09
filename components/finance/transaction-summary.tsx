import { formatMoney, sumMoney } from "@/lib/finance/money"
import type { FinanceCurrencySummary } from "@/lib/finance/queries"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

/**
 * Per-currency totals for a filtered transaction set. Transfers are never
 * counted as income/expense; adjustments are shown separately and folded
 * into Net only when `includeAdjustments` is on.
 */
export function TransactionSummary({
  summaries,
  includeAdjustments,
}: {
  summaries: FinanceCurrencySummary[]
  includeAdjustments: boolean
}) {
  if (summaries.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-muted-foreground">
          No transactions match the current filters.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {summaries.map((summary) => {
        const net = sumMoney([summary.income, `-${summary.expense}`])
        const adjustmentsNet = sumMoney([
          summary.adjustmentIn,
          `-${summary.adjustmentOut}`,
        ])
        const displayNet = includeAdjustments
          ? sumMoney([net, adjustmentsNet])
          : net
        return (
          <Card key={summary.currency.id}>
            <CardHeader>
              <CardTitle>
                {summary.currency.code}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  {summary.currency.symbol}
                </span>
              </CardTitle>
              <CardDescription>
                Transfers excluded from income and expenses.
                {includeAdjustments
                  ? " Net includes adjustments."
                  : " Net excludes adjustments."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Income</span>
                <span className="tabular-nums">
                  {formatMoney(summary.income, summary.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Expenses</span>
                <span className="tabular-nums">
                  {formatMoney(summary.expense, summary.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t pt-1.5 font-medium">
                <span>Net</span>
                <span className="tabular-nums">
                  {formatMoney(displayNet, summary.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Adjustments</span>
                <span className="tabular-nums">
                  {formatMoney(adjustmentsNet, summary.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Transfers in / out</span>
                <span className="tabular-nums">
                  {formatMoney(summary.transferIn, summary.currency)} /{" "}
                  {formatMoney(summary.transferOut, summary.currency)}
                </span>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
