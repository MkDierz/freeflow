import { SiteHeader } from "@/components/shared/site-header"
import { WorkflowTemplateForm } from "@/components/commerce/workflow-template-form"

export default function NewWorkflowPage() {
  return (
    <>
      <SiteHeader title="New workflow" backHref="/admin/workflows" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <WorkflowTemplateForm />
          </div>
        </div>
      </div>
    </>
  )
}
