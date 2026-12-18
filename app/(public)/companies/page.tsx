import type { Metadata } from "next"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getPublicCompanyBlogs } from "@/lib/public-posts"

export const metadata: Metadata = {
  title: "Companies",
  description: "Browse the company blogs and shops published on Freeflow.",
  alternates: { canonical: "/companies" },
}

export default async function CompaniesPage() {
  const companies = await getPublicCompanyBlogs()

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 md:py-12 lg:px-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
          Companies
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Company blogs and shops published on Freeflow.
        </p>
      </div>
      {companies.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {companies.map((company) => (
            <Card key={company.id}>
              <CardHeader>
                <CardTitle>
                  <Link
                    href={`/company/${company.slug}`}
                    className="hover:underline"
                  >
                    {company.displayName}
                  </Link>
                </CardTitle>
                <CardDescription className="line-clamp-2">
                  {company.blogDescription ||
                    `Posts from ${company.displayName}.`}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link href={`/company/${company.slug}`} />}
                  nativeButton={false}
                >
                  Visit blog
                </Button>
                {company.storePublic ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    render={<Link href={`/company/${company.slug}/shop`} />}
                    nativeButton={false}
                  >
                    Visit shop
                  </Button>
                ) : null}
                <span className="ml-auto text-xs text-muted-foreground">
                  {company.publishedPosts}{" "}
                  {company.publishedPosts === 1 ? "post" : "posts"}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
          <p className="font-medium">No companies yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            When companies publish their blogs, they&apos;ll be listed here.
          </p>
        </div>
      )}
    </div>
  )
}
