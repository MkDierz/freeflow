import { notFound } from "next/navigation"

import { ProfileForm } from "@/components/auth/profile-form"
import { SiteHeader } from "@/components/shared/site-header"
import { requireSession } from "@/lib/auth/session"
import { prisma } from "@/lib/db"

export default async function ProfilePage() {
  const session = await requireSession()
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, publicName: true, email: true },
  })
  if (!user) notFound()

  return (
    <>
      <SiteHeader title="Profile" />
      <div className="flex flex-1 flex-col">
        <div className="flex min-w-0 flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
          <div className="w-full max-w-xl">
            <ProfileForm initialValue={user} />
          </div>
        </div>
      </div>
    </>
  )
}
