import { CategoryForm } from "@/components/finance/category-form"
import { CategoryVisibilityToggle } from "@/components/finance/category-visibility-toggle"
import { SiteHeader } from "@/components/shared/site-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireFinanceFeature } from "@/lib/auth/session"
import { RESERVED_SYSTEM_CATEGORY_NAMES } from "@/lib/finance/normalize"
import {
  buildVisibleCategoryTree,
  getUserCategories,
  type UserCategoryRow,
} from "@/lib/finance/queries"
import { setupFinanceForPage } from "@/lib/finance/setup"

function isReserved(row: UserCategoryRow) {
  return (RESERVED_SYSTEM_CATEGORY_NAMES as readonly string[]).includes(
    row.name
  )
}

function CategoryRow({
  row,
  indent,
}: {
  row: UserCategoryRow
  indent?: boolean
}) {
  return (
    <div
      className={
        "flex flex-wrap items-center gap-2 border-b py-2.5 last:border-b-0 " +
        (indent ? "pl-6" : "")
      }
    >
      <span className="font-medium">{row.displayName}</span>
      {row.isSystem ? <Badge variant="secondary">System</Badge> : null}
      <span className="text-sm text-muted-foreground">
        {row.transactionCount} transaction
        {row.transactionCount === 1 ? "" : "s"}
      </span>
      <span className="ml-auto">
        <CategoryVisibilityToggle
          categoryId={row.id}
          hidden={row.isHidden}
          isReserved={isReserved(row)}
        />
      </span>
    </div>
  )
}

export default async function FinanceCategoriesPage() {
  const session = await requireFinanceFeature()
  const scope = {
    companyId: session.companyId,
    membershipId: session.membershipId,
    userId: session.user.id,
  }
  const setupError = await setupFinanceForPage(scope)
  const rows = setupError ? [] : await getUserCategories(scope)
  const tree = buildVisibleCategoryTree(rows)
  const hiddenRows = rows.filter((row) => row.isHidden)

  return (
    <>
      <SiteHeader title="Categories" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          {setupError ? (
            <Alert variant="destructive">
              <AlertTitle>Finance is not set up yet</AlertTitle>
              <AlertDescription>{setupError}</AlertDescription>
            </Alert>
          ) : (
            <>
              <CategoryForm
                roots={tree.map((root) => ({
                  id: root.id,
                  label: root.displayName,
                }))}
              />

              <Card>
                <CardHeader>
                  <CardTitle>Your categories</CardTitle>
                  <CardDescription>
                    Hide categories you don&apos;t use — your past transactions
                    keep their category. Transfer and Adjustment are required
                    for system flows and cannot be hidden.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col">
                  {tree.map((root) => (
                    <div key={root.id} className="flex flex-col">
                      <CategoryRow row={root} />
                      {root.children.map((child) => (
                        <CategoryRow key={child.id} row={child} indent />
                      ))}
                    </div>
                  ))}
                  {tree.length === 0 ? (
                    <p className="py-4 text-sm text-muted-foreground">
                      No visible categories.
                    </p>
                  ) : null}
                </CardContent>
              </Card>

              {hiddenRows.length ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Hidden categories</CardTitle>
                    <CardDescription>
                      Subcategories of hidden roots are hidden too.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col">
                    {hiddenRows.map((row) => (
                      <CategoryRow
                        key={row.id}
                        row={row}
                        indent={!!row.parentId}
                      />
                    ))}
                  </CardContent>
                </Card>
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  )
}
