import { Suspense } from "react"
import Link from "next/link"
import { EllipsisIcon, PencilIcon, PlusIcon } from "lucide-react"

import { DeleteMasterCategoryButton } from "@/components/finance/admin-delete-buttons"
import { SiteHeader } from "@/components/shared/site-header"
import {
  TableFilters,
  TableFiltersSkeleton,
  type TableFilterField,
} from "@/components/shared/table-query-controls"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { requireFeature } from "@/lib/auth/session"
import {
  getMasterCategoriesAdmin,
  type MasterCategoryRow,
} from "@/lib/finance/queries"
import { readString, type RawSearchParams } from "@/lib/table-query"

function CategoryActions({ category }: { category: MasterCategoryRow }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-8" />}
      >
        <EllipsisIcon aria-hidden="true" />
        <span className="sr-only">Open actions for {category.displayName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem
            render={
              <Link href={`/admin/finance/categories/${category.id}/edit`} />
            }
          >
            <PencilIcon aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DeleteMasterCategoryButton
            id={category.id}
            displayName={category.displayName}
          />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const SEARCH_FIELDS = [
  {
    type: "search",
    name: "query",
    label: "Search categories",
    placeholder: "Name…",
  },
] as const satisfies readonly TableFilterField[]

export default async function AdminFinanceCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireFeature("finance-admin")
  const raw = await searchParams
  const search = readString(raw, "query", "", 120)
  const categories = await getMasterCategoriesAdmin(session.companyId, search)

  return (
    <>
      <SiteHeader title="Finance Categories">
        <Button
          render={<Link href="/admin/finance/categories/new" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Category
        </Button>
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <Card className="w-full min-w-0">
            <CardHeader className="border-b">
              <CardTitle>Master categories</CardTitle>
              <CardDescription>
                Shared category definitions (maximum depth 2). System categories
                cannot be deleted; categories in use cannot be deleted either.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex min-w-0 flex-col gap-4">
              <Suspense fallback={<TableFiltersSkeleton />}>
                <TableFilters fields={SEARCH_FIELDS} />
              </Suspense>
              <div className="max-w-full min-w-0 overflow-hidden rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Transactions</TableHead>
                      <TableHead>Users</TableHead>
                      <TableHead>Subcategories</TableHead>
                      <TableHead className="text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.map((category) => (
                      <TableRow key={category.id}>
                        <TableCell className="min-w-56">
                          <div
                            className={
                              "flex flex-wrap items-center gap-2 " +
                              (category.parentId ? "pl-6" : "")
                            }
                          >
                            <Link
                              href={`/admin/finance/categories/${category.id}/edit`}
                              className="font-medium hover:underline"
                            >
                              {category.displayName}
                            </Link>
                            {category.isSystem ? (
                              <Badge variant="secondary">System</Badge>
                            ) : null}
                            {category.parentDisplayName ? (
                              <span className="text-sm text-muted-foreground">
                                under {category.parentDisplayName}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>{category.transactionCount}</TableCell>
                        <TableCell>{category.userCount}</TableCell>
                        <TableCell>{category.childCount}</TableCell>
                        <TableCell className="text-right">
                          <CategoryActions category={category} />
                        </TableCell>
                      </TableRow>
                    ))}
                    {categories.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-10 text-center text-sm text-muted-foreground"
                        >
                          No categories match.
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}
