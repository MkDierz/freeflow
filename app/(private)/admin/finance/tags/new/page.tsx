import { MasterTagForm } from "@/components/finance/master-tag-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireFeature } from "@/lib/auth/session"

export default async function NewMasterFinanceTagPage() {
  await requireFeature("finance-admin")

  return (
    <>
      <SiteHeader title="New Tag" backHref="/admin/finance/tags" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <MasterTagForm mode="create" />
        </div>
      </div>
    </>
  )
}
