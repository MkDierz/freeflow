import Link from "next/link"

import { Button } from "@/components/ui/button"
import { getPublicSession } from "@/lib/auth-session"

/**
 * Server-side session check for the public header: the Dashboard/Login CTA
 * is decided per request, so the correct button ships in SSR HTML (no
 * client session hook, no pending placeholder). The headers() read makes
 * public routes dynamic — that is the accepted trade-off.
 */
export async function PublicSessionNav() {
  const session = await getPublicSession()

  if (session?.user) {
    return (
      <Button
        size="sm"
        render={<Link href="/dashboard" />}
        nativeButton={false}
      >
        Dashboard
      </Button>
    )
  }

  return (
    <Button
      size="sm"
      variant="outline"
      render={<Link href="/login" />}
      nativeButton={false}
    >
      Login
    </Button>
  )
}
