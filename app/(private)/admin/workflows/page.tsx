import Link from "next/link"
import { PlusIcon } from "lucide-react"

import { SiteHeader } from "@/components/shared/site-header"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireCommerceFeature } from "@/lib/auth/session"
import { getWorkflowTemplates } from "@/lib/commerce/workflow-templates"

export default async function AdminWorkflowsPage() {
  await requireCommerceFeature("offerings")
  const templates = await getWorkflowTemplates()

  return (
    <>
      <SiteHeader title="Workflows">
        <Button
          render={<Link href="/admin/workflows/new" />}
          nativeButton={false}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New workflow
        </Button>
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            {templates.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {templates.map((template) => (
                  <Card key={template.id}>
                    <CardHeader>
                      <CardTitle>
                        <Link
                          href={`/admin/workflows/${template.id}/edit`}
                          className="hover:underline"
                        >
                          {template.name}
                        </Link>
                      </CardTitle>
                      {template.description ? (
                        <CardDescription className="line-clamp-2">
                          {template.description}
                        </CardDescription>
                      ) : null}
                    </CardHeader>
                    <CardContent className="flex items-center justify-between gap-2">
                      <p className="text-sm text-muted-foreground">
                        {template.stepCount}{" "}
                        {template.stepCount === 1 ? "step" : "steps"} ·{" "}
                        {template.offeringCount}{" "}
                        {template.offeringCount === 1
                          ? "offering"
                          : "offerings"}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        render={
                          <Link href={`/admin/workflows/${template.id}/edit`} />
                        }
                        nativeButton={false}
                      >
                        Edit
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
                <p className="font-medium">No workflow templates yet</p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Create a reusable workflow — e.g. a landing-page delivery flow
                  — and attach it to multiple offerings.
                </p>
                <Button
                  render={<Link href="/admin/workflows/new" />}
                  nativeButton={false}
                >
                  <PlusIcon aria-hidden="true" data-icon="inline-start" />
                  New workflow
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
