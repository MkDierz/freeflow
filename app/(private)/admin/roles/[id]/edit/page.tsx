import { notFound } from "next/navigation"

import { RoleForm } from "@/components/admin/role-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireFeature } from "@/lib/auth/session"
import { getFeatureOptions, getRoleForEdit } from "@/lib/access/roles"

export default async function EditRolePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requireFeature("roles")
  const { id } = await params
  const [role, features] = await Promise.all([
    getRoleForEdit(session.companyId, id),
    getFeatureOptions(),
  ])
  if (!role) notFound()

  return (
    <>
      <SiteHeader title="Edit Role" backHref="/admin/roles" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <RoleForm
            mode="edit"
            id={role.id}
            features={features}
            initialValue={{
              id: role.id,
              key: role.key,
              name: role.name,
              description: role.description,
              disabled: role.disabled,
              featureIds: role.features.map((item) => item.featureId),
            }}
          />
        </div>
      </div>
    </>
  )
}
