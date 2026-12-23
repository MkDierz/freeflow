import { MasterCategoryForm } from "@/components/finance/master-category-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireFeature } from "@/lib/auth/session"
import { getRootCategoryOptions } from "@/lib/finance/queries"

export default async function NewMasterCategoryPage() {
  const session = await requireFeature("finance-admin")
  const roots = await getRootCategoryOptions(session.companyId)

  return (
    <>
      <SiteHeader title="New Category" backHref="/admin/finance/categories" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <MasterCategoryForm mode="create" roots={roots} />
        </div>
      </div>
    </>
  )
}
