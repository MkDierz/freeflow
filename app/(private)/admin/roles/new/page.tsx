import { RoleForm } from "@/components/admin/role-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireFeature } from "@/lib/auth/session"
import { getFeatureOptions } from "@/lib/access/roles"

export default async function NewRolePage() {
  await requireFeature("roles")
  const features = await getFeatureOptions()

  return (
    <>
      <SiteHeader title="New Role" backHref="/admin/roles" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <RoleForm mode="create" features={features} />
        </div>
      </div>
    </>
  )
}
