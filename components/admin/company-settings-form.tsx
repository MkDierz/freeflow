"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { updateCompanySettings } from "@/lib/actions/companies"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

export type CompanySettingsInitialValue = {
  name: string
  slug: string
  blogVisibility: "PUBLIC" | "PRIVATE" | "DISABLED"
  blogDisplayName: string
  blogDescription: string
  logoUrl: string
}

export function CompanySettingsForm({
  initialValue,
}: {
  initialValue: CompanySettingsInitialValue
}) {
  const router = useRouter()
  const [name, setName] = useState(initialValue.name)
  const [slug, setSlug] = useState(initialValue.slug)
  const [blogVisibility, setBlogVisibility] = useState<
    CompanySettingsInitialValue["blogVisibility"]
  >(initialValue.blogVisibility)
  const [blogDisplayName, setBlogDisplayName] = useState(
    initialValue.blogDisplayName
  )
  const [blogDescription, setBlogDescription] = useState(
    initialValue.blogDescription
  )
  const [logoUrl, setLogoUrl] = useState(initialValue.logoUrl)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const [isPending, startTransition] = useTransition()

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) return
    setError(null)
    setFieldErrors({})
    setSaved(false)
    startTransition(async () => {
      const result = await updateCompanySettings({
        name,
        slug,
        blogVisibility,
        blogDisplayName,
        blogDescription,
        logoUrl,
      })
      if (!result.ok) {
        setError(result.formError ?? "Unable to save settings.")
        const messages: Record<string, string> = {}
        for (const [key, values] of Object.entries(result.fieldErrors ?? {})) {
          if (values[0]) messages[key] = values[0]
        }
        setFieldErrors(messages)
        return
      }
      setSaved(true)
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="company-name">Company name</FieldLabel>
          <Input
            id="company-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={isPending}
            required
          />
          {fieldErrors.name ? (
            <p className="text-sm text-destructive">{fieldErrors.name}</p>
          ) : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="company-slug">Blog URL slug</FieldLabel>
          <Input
            id="company-slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            disabled={isPending}
            required
          />
          <p className="text-sm text-muted-foreground">
            Your blog lives at <code>/company/{slug || "…"}</code>. Changing
            this breaks existing links.
          </p>
          {fieldErrors.slug ? (
            <p className="text-sm text-destructive">{fieldErrors.slug}</p>
          ) : null}
        </Field>
        <Field>
          <FieldLabel>Blog visibility</FieldLabel>
          <Select
            value={blogVisibility}
            onValueChange={(next) =>
              setBlogVisibility(
                (next as CompanySettingsInitialValue["blogVisibility"]) ??
                  "PUBLIC"
              )
            }
          >
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Choose visibility" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PUBLIC">
                Public — anyone can read the company blog
              </SelectItem>
              <SelectItem value="PRIVATE">
                Private — only company members
              </SelectItem>
              <SelectItem value="DISABLED">Disabled — blog off</SelectItem>
            </SelectContent>
          </Select>
          {fieldErrors.blogVisibility ? (
            <p className="text-sm text-destructive">
              {fieldErrors.blogVisibility}
            </p>
          ) : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="blog-display-name">
            Public blog name (optional)
          </FieldLabel>
          <Input
            id="blog-display-name"
            value={blogDisplayName}
            onChange={(event) => setBlogDisplayName(event.target.value)}
            placeholder={name}
            disabled={isPending}
          />
          <p className="text-sm text-muted-foreground">
            Shown as the blog title when configured; otherwise the company name
            is used.
          </p>
        </Field>
        <Field>
          <FieldLabel htmlFor="blog-description">
            Blog description (optional)
          </FieldLabel>
          <Textarea
            id="blog-description"
            value={blogDescription}
            onChange={(event) => setBlogDescription(event.target.value)}
            disabled={isPending}
            rows={3}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="logo-url">Logo URL (optional)</FieldLabel>
          <Input
            id="logo-url"
            value={logoUrl}
            onChange={(event) => setLogoUrl(event.target.value)}
            placeholder="https://…"
            disabled={isPending}
          />
          {fieldErrors.logoUrl ? (
            <p className="text-sm text-destructive">{fieldErrors.logoUrl}</p>
          ) : null}
        </Field>
      </FieldGroup>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-muted-foreground">
          Saved.
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  )
}
