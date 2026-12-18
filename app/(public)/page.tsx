import type { Metadata } from "next"
import Link from "next/link"

import {
  NewspaperIcon,
  StoreIcon,
  WalletIcon,
  WorkflowIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export const metadata: Metadata = {
  description:
    "Publish, sell, and keep the books in one workspace — company blogs, storefronts, order workflows, and a shared multi-currency finance ledger.",
  alternates: { canonical: "/" },
}

const FEATURES = [
  {
    icon: NewspaperIcon,
    title: "Posts & company blogs",
    description:
      "Rich-text posts with tags, SEO overrides, and view analytics — plus a blog per company that can be public, private to members, or disabled.",
  },
  {
    icon: StoreIcon,
    title: "Company shops",
    description:
      "Storefronts for products, services, and bundles at each company's slug. Clients book online; staff verify manual payments into the ledger.",
  },
  {
    icon: WorkflowIcon,
    title: "Orders & workflows",
    description:
      "Configurable fulfillment graphs with loops and client-review steps, gated per-step tasks, and a client portal for live order progress.",
  },
  {
    icon: WalletIcon,
    title: "Finance ledger",
    description:
      "Wallets, income, expenses, and transfers in a shared multi-currency ledger, with sale transactions booked atomically and locked to their order.",
  },
] as const

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col px-4 lg:px-6">
      <section className="flex flex-col items-center gap-6 py-16 text-center md:py-24">
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance lg:text-5xl">
          Publish, sell, and keep the books in one workspace.
        </h1>
        <p className="max-w-2xl text-balance text-muted-foreground lg:text-lg">
          Freeflow pairs an SEO-friendly posts CMS with company storefronts,
          order workflows, and a shared finance ledger — each company&apos;s
          data isolated, access decided by role.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            size="lg"
            className="h-12 px-8 text-base"
            render={<Link href="/posts" />}
            nativeButton={false}
          >
            Browse posts
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="h-12 px-8 text-base"
            render={<Link href="/register" />}
            nativeButton={false}
          >
            Create account
          </Button>
        </div>
      </section>
      <section className="flex flex-col gap-8 pb-16 md:pb-24">
        <div className="flex flex-col items-center gap-3 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-balance">
            Everything in one place
          </h2>
          <p className="max-w-2xl text-balance text-muted-foreground">
            Content, commerce, and finance ship together — every company&apos;s
            data isolated, every screen scoped by role and feature.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FEATURES.map((feature) => (
            <Card key={feature.title}>
              <CardHeader>
                <div className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <feature.icon aria-hidden="true" className="size-5" />
                </div>
                <CardTitle>{feature.title}</CardTitle>
                <CardDescription>{feature.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>
    </div>
  )
}
