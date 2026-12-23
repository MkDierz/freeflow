import Link from "next/link"

import { PublicSessionNav } from "@/components/public/public-session-nav"
import { Button } from "@/components/ui/button"

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 lg:px-6">
        <Link
          href="/"
          className="text-base font-semibold tracking-tight hover:opacity-80"
        >
          Freeflow
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            render={<Link href="/posts" />}
            nativeButton={false}
          >
            Posts
          </Button>
          <Button
            size="sm"
            variant="ghost"
            render={<Link href="/companies" />}
            nativeButton={false}
          >
            Companies
          </Button>
          <PublicSessionNav />
        </div>
      </div>
    </header>
  )
}
