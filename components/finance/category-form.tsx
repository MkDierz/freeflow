"use client"

import { useEffect, useState } from "react"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import { useRouter } from "next/navigation"

import { createCategoryForm } from "@/lib/actions/finance"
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

function fieldErrors(state: FinanceActionResult, name: string) {
  if (state.ok) return undefined
  return state.fieldErrors?.[name]?.join(" ")
}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : "Create Category"}
    </Button>
  )
}

export function CategoryForm({
  roots,
}: {
  roots: { id: string; label: string }[]
}) {
  const router = useRouter()
  const [name, setName] = useState("")
  const [parentId, setParentId] = useState("")
  const [state, formAction] = useActionState<FinanceActionResult, FormData>(
    createCategoryForm,
    { ok: false }
  )

  // Reset the form once per successful submit (render-phase adjustment of
  // local state, per React docs) and refresh the server-rendered list.
  const [wasOk, setWasOk] = useState(false)
  if (state.ok && !wasOk) {
    setWasOk(true)
    setName("")
    setParentId("")
  } else if (!state.ok && wasOk) {
    setWasOk(false)
  }
  useEffect(() => {
    if (state.ok) router.refresh()
  }, [state.ok, router])

  return (
    <form action={formAction}>
      <Card>
        <CardHeader>
          <CardTitle>New category</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="categoryName">Name</FieldLabel>
              <Input
                id="categoryName"
                name="name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                required
                maxLength={80}
                placeholder="Web hosting"
                aria-invalid={!!fieldErrors(state, "name")}
              />
              <FieldDescription>
                Names are normalized (lowercase, single spaces). Categories are
                shared definitions — you can hide ones you don&apos;t use.
              </FieldDescription>
              {fieldErrors(state, "name") ? (
                <FieldDescription>
                  {fieldErrors(state, "name")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="parentCategory">
                Parent category (optional)
              </FieldLabel>
              <input type="hidden" name="parentId" value={parentId} />
              <Select
                items={[
                  { label: "Root category", value: "" },
                  ...roots.map((root) => ({
                    label: root.label,
                    value: root.id,
                  })),
                ]}
                value={parentId}
                onValueChange={(next) => setParentId(next ?? "")}
              >
                <SelectTrigger id="parentCategory" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="">Root category</SelectItem>
                    {roots.map((root) => (
                      <SelectItem key={root.id} value={root.id}>
                        {root.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>
                Leave empty for a root category, or pick a root to create a
                subcategory (maximum depth 2).
              </FieldDescription>
              {fieldErrors(state, "parentId") ? (
                <FieldDescription>
                  {fieldErrors(state, "parentId")}
                </FieldDescription>
              ) : null}
            </Field>
            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Category created.
              </p>
            ) : state.formError && !state.fieldErrors ? (
              <p role="alert" className="text-sm text-destructive">
                {state.formError}
              </p>
            ) : null}
            <div>
              <SubmitButton />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
    </form>
  )
}
