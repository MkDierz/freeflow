"use client"

import Link from "next/link"

import { Button } from "@/components/ui/button"
import { useSession } from "@/lib/auth-client"

/**
 * Smallest client leaf of the public header. Kept client-side (via the
 * session hook) so public pages stay static/ISR instead of opting into
 * dynamic rendering through a server-side headers() read.
 */
export function PublicSessionNav() {
  const { data: session, isPending } = useSession()

  if (isPending) {
    // Neutral placeholder keeps the header layout stable while the
    // session request resolves.
    return <span aria-hidden="true" className="h-8 w-20" />
  }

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
