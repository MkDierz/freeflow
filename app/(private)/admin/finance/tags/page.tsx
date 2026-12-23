import { Suspense } from "react"
import Link from "next/link"
import { EllipsisIcon, PencilIcon, PlusIcon } from "lucide-react"

import { DeleteMasterFinanceTagButton } from "@/components/finance/admin-delete-buttons"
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
  getMasterFinanceTagsAdmin,
  type MasterFinanceTagRow,
} from "@/lib/finance/queries"
import { readString, type RawSearchParams } from "@/lib/table-query"

function TagActions({ tag }: { tag: MasterFinanceTagRow }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-8" />}
      >
        <EllipsisIcon aria-hidden="true" />
        <span className="sr-only">Open actions for {tag.slug}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem
            render={<Link href={`/admin/finance/tags/${tag.id}/edit`} />}
          >
            <PencilIcon aria-hidden="true" />
            Edit
          </DropdownMenuItem>
          <DeleteMasterFinanceTagButton id={tag.id} slug={tag.slug} />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const SEARCH_FIELDS = [
  {
    type: "search",
    name: "query",
    label: "Search tags",
    placeholder: "Slug…",
  },
] as const satisfies readonly TableFilterField[]

export default async function AdminFinanceTagsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireFeature("finance-admin")
  const raw = await searchParams
  const search = readString(raw, "query", "", 120)
  const tags = await getMasterFinanceTagsAdmin(session.companyId, search)

  return (
    <>
      <SiteHeader title="Finance Tags">
        <Button
          render={<Link href="/admin/finance/tags/new" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New Tag
        </Button>
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <Card className="w-full min-w-0">
            <CardHeader className="border-b">
              <CardTitle>Master tags</CardTitle>
              <CardDescription>
                Shared finance tag definitions (slugs). Tags used by
                transactions cannot be deleted.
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
                      <TableHead>Tag</TableHead>
                      <TableHead>Transactions</TableHead>
                      <TableHead>Users</TableHead>
                      <TableHead className="text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tags.map((tag) => (
                      <TableRow key={tag.id}>
                        <TableCell className="min-w-48">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/admin/finance/tags/${tag.id}/edit`}
                              className="font-medium hover:underline"
                            >
                              {tag.slug}
                            </Link>
                            {tag.isSystem ? (
                              <Badge variant="secondary">System</Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>{tag.transactionCount}</TableCell>
                        <TableCell>{tag.userCount}</TableCell>
                        <TableCell className="text-right">
                          <TagActions tag={tag} />
                        </TableCell>
                      </TableRow>
                    ))}
                    {tags.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="py-10 text-center text-sm text-muted-foreground"
                        >
                          No tags match.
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
