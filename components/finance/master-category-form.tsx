"use client"

import { useState } from "react"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"

import {
  createMasterCategoryForm,
  updateMasterCategoryForm,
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

function SubmitButton({ mode }: { mode: "create" | "edit" }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending
        ? "Saving…"
        : mode === "create"
          ? "Create Category"
          : "Save Category"}
    </Button>
  )
}

export function MasterCategoryForm({
  mode,
  id,
  initialValue = {},
  roots,
  hasChildren = false,
  isReserved = false,
}: {
  mode: "create" | "edit"
  id?: string
  initialValue?: { name?: string; parentId?: string | null }
  roots: { id: string; label: string }[]
  hasChildren?: boolean
  isReserved?: boolean
}) {
  const locked = isReserved || (mode === "edit" && hasChildren)
  const [name, setName] = useState(initialValue.name ?? "")
  const [parentId, setParentId] = useState(initialValue.parentId ?? "")

  const action =
    mode === "create"
      ? createMasterCategoryForm
      : updateMasterCategoryForm.bind(null, id ?? "")
  const [state, formAction] = useActionState<FinanceActionResult, FormData>(
    action,
    { ok: false }
  )

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>
            {mode === "create" ? "New category" : "Edit category"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                name="name"
                value={name}
                disabled={isReserved}
                onChange={(event) => setName(event.currentTarget.value)}
                required
                maxLength={80}
                aria-invalid={!!fieldErrors(state, "name")}
              />
              <FieldDescription>
                Stored normalized: lowercase, single spaces. Displayed in Title
                Case to users.
                {isReserved
                  ? " This system category cannot be renamed or moved."
                  : ""}
              </FieldDescription>
              {fieldErrors(state, "name") ? (
                <FieldDescription>
                  {fieldErrors(state, "name")}
                </FieldDescription>
              ) : null}
            </Field>

            <input type="hidden" name="parentId" value={parentId} />
            <Field>
              <FieldLabel htmlFor="parentId">Parent category</FieldLabel>
              <Select
                items={[
                  { label: "Root category", value: "" },
                  ...roots.map((root) => ({
                    label: root.label,
                    value: root.id,
                  })),
                ]}
                value={parentId}
                disabled={locked}
                onValueChange={(next) => setParentId(next ?? "")}
              >
                <SelectTrigger id="parentId" className="w-full">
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
              {mode === "edit" && hasChildren && !isReserved ? (
                <FieldDescription>
                  This category has subcategories, so it must stay a root
                  category (maximum depth 2).
                </FieldDescription>
              ) : (
                <FieldDescription>
                  Choose a root to make this a subcategory.
                </FieldDescription>
              )}
              {fieldErrors(state, "parentId") ? (
                <FieldDescription>
                  {fieldErrors(state, "parentId")}
                </FieldDescription>
              ) : null}
            </Field>

            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Saved.{" "}
                <Link href="/admin/finance/categories" className="underline">
                  Back to categories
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
                render={<Link href="/admin/finance/categories" />}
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
