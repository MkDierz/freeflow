import { notFound } from "next/navigation"

import { MasterTagForm } from "@/components/finance/master-tag-form"
import { SiteHeader } from "@/components/shared/site-header"
import { Badge } from "@/components/ui/badge"
import { requireFeature } from "@/lib/auth/session"
import { getMasterFinanceTagForEdit } from "@/lib/finance/queries"

export default async function EditMasterFinanceTagPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requireFeature("finance-admin")
  const { id } = await params
  const tag = await getMasterFinanceTagForEdit(session.companyId, id)
  if (!tag) notFound()

  return (
    <>
      <SiteHeader title="Edit Tag" backHref="/admin/finance/tags">
        {tag.isSystem ? (
          <Badge variant="secondary" className="h-7">
            System
          </Badge>
        ) : null}
      </SiteHeader>
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <MasterTagForm mode="edit" id={tag.id} initialSlug={tag.slug} />
        </div>
      </div>
    </>
  )
}
