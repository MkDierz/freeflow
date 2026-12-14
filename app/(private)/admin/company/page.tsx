import { CompanySettingsForm } from "@/components/company-settings-form"
import { SiteHeader } from "@/components/site-header"
import { requireFeature } from "@/lib/auth-session"
import { prisma } from "@/lib/db"

export default async function CompanySettingsPage() {
  const session = await requireFeature("company-settings")
  const company = await prisma.company.findUniqueOrThrow({
    where: { id: session.companyId },
  })

  return (
    <>
      <SiteHeader title="Company Settings" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <div className="max-w-2xl">
            <CompanySettingsForm
              initialValue={{
                name: company.name,
                slug: company.slug,
                blogVisibility: company.blogVisibility,
                blogDisplayName: company.blogDisplayName ?? "",
                blogDescription: company.blogDescription ?? "",
                logoUrl: company.logoUrl ?? "",
              }}
            />
          </div>
        </div>
      </div>
    </>
  )
}
