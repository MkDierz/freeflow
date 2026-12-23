import { notFound } from "next/navigation"

import { SiteHeader } from "@/components/shared/site-header"
import { WorkflowTemplateForm } from "@/components/commerce/workflow-template-form"
import { requireCommerceFeature } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { getWorkflowTemplateForEdit } from "@/lib/commerce/workflow-templates"

export default async function EditWorkflowPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  await requireCommerceFeature("offerings")
  const template = await getWorkflowTemplateForEdit(id)
  if (!template) notFound()

  const offeringCount = await prisma.offering.count({
    where: { workflowTemplateId: template.id },
  })

  return (
    <>
      <SiteHeader
        title={`Workflow: ${template.name}`}
        backHref="/admin/workflows"
      />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <WorkflowTemplateForm
              initial={template}
              offeringCount={offeringCount}
            />
          </div>
        </div>
      </div>
    </>
  )
}
