"use client"

import type { ReactNode } from "react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useScrollSpy } from "@/hooks/use-scroll-spy"
import { cn } from "@/lib/utils"

export type FormSectionDef = {
  id: string
  label: string
  icon?: ReactNode
}

/** Sticky section rail + scrollable cards — Jetstream-style long-form layout. */
export function FormSections({
  sections,
  children,
  className,
}: {
  sections: readonly FormSectionDef[]
  children: ReactNode
  className?: string
}) {
  const [active, setActive] = useScrollSpy(sections.map((section) => section.id))

  function jumpTo(id: string) {
    setActive(id)
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <div
      className={cn(
        "grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)]",
        className
      )}
    >
      <nav
        aria-label="Form sections"
        className="lg:sticky lg:top-24 lg:self-start"
      >
        {/* Mobile: horizontal chips */}
        <div className="flex gap-1 overflow-x-auto pb-1 lg:hidden">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => jumpTo(section.id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                active === section.id
                  ? "border-primary/30 bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:bg-accent"
              )}
            >
              {section.icon}
              {section.label}
            </button>
          ))}
        </div>

        {/* Desktop: vertical rail */}
        <div className="hidden flex-col gap-1 border-l border-border lg:flex">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => jumpTo(section.id)}
              aria-current={active === section.id ? "location" : undefined}
              className={cn(
                "-ml-px flex items-center gap-2 border-l-2 py-1.5 pr-2 pl-3 text-left text-sm transition-colors",
                active === section.id
                  ? "border-primary font-medium text-primary"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
              )}
            >
              {section.icon}
              <span>{section.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </div>
  )
}

export function FormSection({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
