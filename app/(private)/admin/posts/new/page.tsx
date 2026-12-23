import { PostForm } from "@/components/posts/post-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireWriterFeature } from "@/lib/auth/session"

export default async function NewPostPage() {
  await requireWriterFeature("posts")

  return (
    <>
      <SiteHeader title="New Post" backHref="/admin/posts" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <PostForm mode="create" />
        </div>
      </div>
    </>
  )
}
