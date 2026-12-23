import { TagsTable } from "@/components/posts/tags-table"
import { SiteHeader } from "@/components/shared/site-header"
import { requireWriterFeature } from "@/lib/auth/session"
import { getTags, parseTagsQuery } from "@/lib/posts/admin"
import { toURLSearchParams, type RawSearchParams } from "@/lib/table-query"

export default async function AdminTagsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const session = await requireWriterFeature("tags")
  const rawSearchParams = await searchParams
  const query = parseTagsQuery(rawSearchParams)
  const currentParams = toURLSearchParams(rawSearchParams)
  const result = await getTags(query, session.companyId)

  return (
    <>
      <SiteHeader title="Tags" />
      <div className="flex flex-1 flex-col">
        <div className="@container/main flex flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
            <TagsTable
              query={query}
              result={result}
              currentParams={currentParams}
            />
          </div>
        </div>
      </div>
    </>
  )
}
