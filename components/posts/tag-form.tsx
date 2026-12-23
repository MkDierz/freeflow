"use client"

import { useState, useActionState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"

import { createTagForm } from "@/lib/actions/tags"
import { updateTagForm } from "@/lib/actions/tags"
import type { ActionResult } from "@/lib/posts/tags"
import { slugify } from "@/lib/content"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export type TagFormInitialValue = {
  id?: string
  name?: string
  slug?: string
  description?: string | null
}

function fieldErrors(state: ActionResult, name: string) {
  if (state.ok) return undefined
  return state.fieldErrors?.[name]?.join(" ")
}

function SubmitButton({ mode }: { mode: "create" | "edit" }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : mode === "create" ? "Create Tag" : "Save Tag"}
    </Button>
  )
}

export function TagForm({
  mode,
  initialValue = {},
  id,
}: {
  mode: "create" | "edit"
  initialValue?: TagFormInitialValue
  id?: string
}) {
  const [name, setName] = useState(initialValue.name ?? "")
  const [slug, setSlug] = useState(initialValue.slug ?? "")
  const [slugTouched, setSlugTouched] = useState(Boolean(initialValue.slug))
  const [description, setDescription] = useState(initialValue.description ?? "")

  const action =
    mode === "create"
      ? createTagForm
      : updateTagForm.bind(null, id ?? initialValue.id ?? "")
  const [state, formAction] = useActionState<ActionResult, FormData>(action, {
    ok: false,
  })

  const generatedSlug = slugify(slugTouched ? slug : name)
  const errorMessage = state.ok ? undefined : state.formError

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{mode === "create" ? "New tag" : "Edit tag"}</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(event) => {
                  setName(event.currentTarget.value)
                  if (!slugTouched) setSlug(slugify(event.currentTarget.value))
                }}
                required
                maxLength={80}
                aria-invalid={!!fieldErrors(state, "name")}
              />
              {fieldErrors(state, "name") ? (
                <FieldDescription>
                  {fieldErrors(state, "name")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="slug">Slug</FieldLabel>
              <Input
                id="slug"
                name="slug"
                value={slugTouched ? slug : generatedSlug}
                onChange={(event) => {
                  setSlug(event.currentTarget.value)
                  setSlugTouched(true)
                }}
                maxLength={80}
                aria-invalid={!!fieldErrors(state, "slug")}
              />
              <FieldDescription>
                Generated from name when blank; uniqueness is checked on save.
              </FieldDescription>
              {fieldErrors(state, "slug") ? (
                <FieldDescription>
                  {fieldErrors(state, "slug")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                name="description"
                value={description}
                onChange={(event) => setDescription(event.currentTarget.value)}
                maxLength={240}
                aria-invalid={!!fieldErrors(state, "description")}
              />
              {fieldErrors(state, "description") ? (
                <FieldDescription>
                  {fieldErrors(state, "description")}
                </FieldDescription>
              ) : null}
            </Field>
            {errorMessage ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage}
              </p>
            ) : null}
            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Saved.{" "}
                <Link href="/admin/tags" className="underline">
                  Back to tags
                </Link>
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              <SubmitButton mode={mode} />
              <Button
                type="button"
                variant="outline"
                render={<Link href="/admin/tags" />}
                nativeButton={false}
              >
                Cancel
              </Button>
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
    </form>
  )
}
