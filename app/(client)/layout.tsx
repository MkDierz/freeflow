import Link from "next/link"
import type { ReactNode } from "react"

import { requireSession } from "@/lib/auth-session"

export default async function ClientLayout({
  children,
}: {
  children: ReactNode
}) {
  const session = await requireSession()
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex h-14 items-center gap-4 border-b px-4 lg:px-6">
        <Link href="/" className="font-semibold">
          Freeflow
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/account/orders" className="hover:underline">
            My Orders
          </Link>
          <Link href="/posts" className="hover:underline">
            Posts
          </Link>
          <Link href="/dashboard" className="hover:underline">
            Dashboard
          </Link>
        </nav>
        <p className="ms-auto truncate text-sm text-muted-foreground">
          {session.user.name}
        </p>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  )
}
