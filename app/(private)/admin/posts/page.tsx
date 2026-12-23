import { BlogPostsTable } from "@/components/posts/posts-table"
import { SiteHeader } from "@/components/shared/site-header"
import { requireWriterFeature } from "@/lib/auth/session"
import {
  getBlogAuthorOptions,
  getBlogPosts,
  getBlogTagOptions,
  parseBlogPostsQuery,
} from "@/lib/posts/admin"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export default async function AdminPostsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireWriterFeature("posts")
  const rawSearchParams = await searchParams
  const query = parseBlogPostsQuery(rawSearchParams)
  const currentParams = toURLSearchParams(rawSearchParams)
  const viewerIsAdmin = session.tenant.isCompanyAdmin
  const [result, tagOptions, authorOptions] = await Promise.all([
    getBlogPosts(query, session.companyId),
    getBlogTagOptions(session.companyId),
    viewerIsAdmin
      ? getBlogAuthorOptions(session.companyId)
      : Promise.resolve([]),
  ])

  return (
    <>
      <SiteHeader title="Posts" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <BlogPostsTable
              query={query}
              result={result}
              currentParams={currentParams}
              tagOptions={tagOptions}
              authorOptions={authorOptions}
            />
          </div>
        </div>
      </div>
    </>
  )
}
