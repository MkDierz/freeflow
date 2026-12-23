import { notFound } from "next/navigation"

import { MasterCategoryForm } from "@/components/finance/master-category-form"
import { SiteHeader } from "@/components/shared/site-header"
import { Badge } from "@/components/ui/badge"
import { requireFeature } from "@/lib/auth/session"
import { RESERVED_SYSTEM_CATEGORY_NAMES } from "@/lib/finance/normalize"
import {
  getMasterCategoryForEdit,
  getRootCategoryOptions,
} from "@/lib/finance/queries"

export default async function EditMasterCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requireFeature("finance-admin")
  const { id } = await params
  const [category, roots] = await Promise.all([
    getMasterCategoryForEdit(session.companyId, id),
    getRootCategoryOptions(session.companyId, id),
  ])
  if (!category) notFound()

  const isReserved = (
    RESERVED_SYSTEM_CATEGORY_NAMES as readonly string[]
  ).includes(category.name)

  return (
    <>
      <SiteHeader title="Edit Category" backHref="/admin/finance/categories">
        {category.isSystem ? (
          <Badge variant="secondary" className="h-7">
            System
          </Badge>
        ) : null}
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <MasterCategoryForm
            mode="edit"
            id={category.id}
            roots={roots}
            hasChildren={category.childCount > 0}
            isReserved={isReserved}
            initialValue={{ name: category.name, parentId: category.parentId }}
          />
        </div>
      </div>
    </>
  )
}
