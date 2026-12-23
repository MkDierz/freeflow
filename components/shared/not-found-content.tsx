import Link from "next/link"
import { FileQuestionIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

export type NotFoundAction = { href: string; label: string }

/**
 * Shared 404 body for the root, public, and private not-found boundaries.
 * Server Component only (the root boundary ships with every route), styled
 * from the `Empty` primitives with a large 404 marker.
 */
export function NotFoundContent({
  description,
  primaryAction,
  secondaryAction,
}: {
  description: string
  primaryAction: NotFoundAction
  secondaryAction?: NotFoundAction
}) {
  return (
    <Empty className="border-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestionIcon aria-hidden="true" />
        </EmptyMedia>
        <p className="text-sm font-semibold tracking-widest text-muted-foreground">
          404
        </p>
        <EmptyTitle className="text-2xl sm:text-3xl">Page not found</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            render={<Link href={primaryAction.href} />}
            nativeButton={false}
          >
            {primaryAction.label}
          </Button>
          {secondaryAction ? (
            <Button
              variant="outline"
              render={<Link href={secondaryAction.href} />}
              nativeButton={false}
            >
              {secondaryAction.label}
            </Button>
          ) : null}
        </div>
      </EmptyContent>
    </Empty>
  )
}
