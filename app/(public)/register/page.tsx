import { RegisterForm } from "@/components/auth/register-form"
import { readString, type RawSearchParams } from "@/lib/table-query"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const raw = await searchParams
  const next = readString(raw, "next", "", 500)
  const callbackPath =
    next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard"
  return (
    <div className="flex w-full flex-1 items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <RegisterForm callbackPath={callbackPath} />
      </div>
    </div>
  )
}
