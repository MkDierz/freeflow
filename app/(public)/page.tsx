import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col px-4 lg:px-6">
      <section className="flex flex-col items-center gap-6 py-16 text-center md:py-24">
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance lg:text-5xl">
          Stories, notes, and ideas from Freeflow.
        </h1>
        <p className="max-w-2xl text-balance text-muted-foreground lg:text-lg">
          Browse articles on building better products, cleaner content, and
          calmer workflows.
        </p>
        <Button
          size="lg"
          className="h-12 px-8 text-base"
          render={<Link href="/posts" />}
          nativeButton={false}
        >
          Browse posts
        </Button>
      </section>
    </div>
  )
}
