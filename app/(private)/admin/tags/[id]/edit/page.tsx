import { notFound } from "next/navigation"

import { TagForm } from "@/components/posts/tag-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireWriterFeature } from "@/lib/auth/session"
import { getTagForEdit } from "@/lib/posts/tags"

export default async function EditTagPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireWriterFeature("tags")
  const { id } = await params
  const tag = await getTagForEdit(id)
  if (!tag) notFound()

  return (
    <>
      <SiteHeader title="Edit Tag" backHref="/admin/tags" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <TagForm
            mode="edit"
            id={tag.id}
            initialValue={{
              id: tag.id,
              name: tag.name,
              slug: tag.slug,
              description: tag.description,
            }}
          />
        </div>
      </div>
    </>
  )
}
