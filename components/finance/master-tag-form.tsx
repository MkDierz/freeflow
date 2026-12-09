"use client"

import { useState } from "react"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"

import {
  createMasterFinanceTagForm,
  updateMasterFinanceTagForm,
} from "@/lib/actions/finance-admin"
import type { FinanceActionResult } from "@/lib/finance/mutations"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

function fieldErrors(state: FinanceActionResult, name: string) {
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

export function MasterTagForm({
  mode,
  id,
  initialSlug = "",
}: {
  mode: "create" | "edit"
  id?: string
  initialSlug?: string
}) {
  const [slug, setSlug] = useState(initialSlug)
  const action =
    mode === "create"
      ? createMasterFinanceTagForm
      : updateMasterFinanceTagForm.bind(null, id ?? "")
  const [state, formAction] = useActionState<FinanceActionResult, FormData>(
    action,
    { ok: false }
  )

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{mode === "create" ? "New tag" : "Edit tag"}</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="slug">Tag</FieldLabel>
              <Input
                id="slug"
                name="slug"
                value={slug}
                onChange={(event) => setSlug(event.currentTarget.value)}
                required
                maxLength={80}
                placeholder="tax-deductible"
                aria-invalid={!!fieldErrors(state, "slug")}
              />
              <FieldDescription>
                Stored as a slug: lowercase, spaces and punctuation collapsed to
                single hyphens.
              </FieldDescription>
              {fieldErrors(state, "slug") ? (
                <FieldDescription>
                  {fieldErrors(state, "slug")}
                </FieldDescription>
              ) : null}
            </Field>

            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Saved.{" "}
                <Link href="/admin/finance/tags" className="underline">
                  Back to tags
                </Link>
              </p>
            ) : state.formError && !state.fieldErrors ? (
              <p role="alert" className="text-sm text-destructive">
                {state.formError}
              </p>
            ) : null}

            <div className="flex items-center gap-2">
              <SubmitButton mode={mode} />
              <Button
                type="button"
                variant="outline"
                render={<Link href="/admin/finance/tags" />}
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
