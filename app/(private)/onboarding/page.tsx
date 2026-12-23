import { redirect } from "next/navigation"

import { CreateCompanyForm } from "@/components/auth/create-company-form"
import { SiteHeader } from "@/components/shared/site-header"
import { getTenantContext, requireSession } from "@/lib/auth/session"

export default async function OnboardingPage() {
  await requireSession()
  const tenant = await getTenantContext()
  if (tenant) redirect("/dashboard")

  return (
    <>
      <SiteHeader title="Welcome to Freeflow" />
      <div className="flex flex-1 flex-col">
        <div className="flex flex-col items-center gap-4 px-4 py-10">
          <CreateCompanyForm />
          <p className="max-w-md text-center text-sm text-muted-foreground">
            Already part of a company? Ask its admin to add you by email from
            the Members page — your company will appear in the switcher.
          </p>
        </div>
      </div>
    </>
  )
}
