import Link from "next/link"

import { CompanyDisabledToggle } from "@/components/platform/company-disabled-toggle"
import { SiteHeader } from "@/components/shared/site-header"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { requirePlatformAdmin } from "@/lib/auth/session"
import { prisma } from "@/lib/db"

export default async function PlatformCompaniesPage() {
  await requirePlatformAdmin()

  const companies = await prisma.company.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      _count: { select: { memberships: true, posts: true, wallets: true } },
    },
  })

  return (
    <>
      <SiteHeader title="Companies" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <p className="max-w-2xl text-sm text-muted-foreground">
            Platform view of every company on this deployment. Disabling a
            company blocks all of its members immediately; tenant data itself
            stays readable only by that company&apos;s members.
          </p>
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Blog</TableHead>
                  <TableHead>Members</TableHead>
                  <TableHead>Posts</TableHead>
                  <TableHead>Wallets</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{company.name}</span>
                        <span className="text-muted-foreground">
                          /company/{company.slug}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          company.blogVisibility === "PUBLIC"
                            ? "secondary"
                            : "outline"
                        }
                      >
                        {company.blogVisibility}
                      </Badge>
                    </TableCell>
                    <TableCell>{company._count.memberships}</TableCell>
                    <TableCell>{company._count.posts}</TableCell>
                    <TableCell>{company._count.wallets}</TableCell>
                    <TableCell>
                      <Badge
                        variant={company.disabled ? "destructive" : "default"}
                      >
                        {company.disabled ? "Disabled" : "Active"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/company/${company.slug}`}
                          className="text-sm text-muted-foreground hover:text-foreground"
                        >
                          View blog
                        </Link>
                        <CompanyDisabledToggle
                          id={company.id}
                          name={company.name}
                          disabled={company.disabled}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </>
  )
}
