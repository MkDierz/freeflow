"use client"

import { useState, useActionState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"

import { createRole, updateRole } from "@/lib/actions/roles"
import type { ActionResult } from "@/lib/posts/mutations"
import type { Feature } from "@prisma/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

export type RoleFormInitialValue = {
  id?: string
  key?: string
  name?: string
  description?: string | null
  disabled?: boolean
  featureIds?: string[]
}

function fieldErrors(state: ActionResult, name: string) {
  if (state.ok) return undefined
  return state.fieldErrors?.[name]?.join(" ")
}

function SubmitButton({ mode }: { mode: "create" | "edit" }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : mode === "create" ? "Create Role" : "Save Role"}
    </Button>
  )
}

export function RoleForm({
  mode,
  initialValue = {},
  id,
  features,
}: {
  mode: "create" | "edit"
  initialValue?: RoleFormInitialValue
  id?: string
  features: Pick<Feature, "id" | "key" | "name" | "description">[]
}) {
  const [name, setName] = useState(initialValue.name ?? "")
  const [description, setDescription] = useState(initialValue.description ?? "")
  const [disabled, setDisabled] = useState(Boolean(initialValue.disabled))
  const [selectedFeatureIds, setSelectedFeatureIds] = useState<Set<string>>(
    new Set(initialValue.featureIds ?? [])
  )

  const action =
    mode === "create"
      ? createRole
      : updateRole.bind(null, id ?? initialValue.id ?? "")
  const [state, formAction] = useActionState<ActionResult, FormData>(
    async (_prev, formData) => {
      const featureIds = formData.getAll("featureIds").map(String)
      const payload = {
        name: String(formData.get("name") ?? ""),
        key: mode === "create" ? String(formData.get("key") ?? "") : undefined,
        description: String(formData.get("description") ?? ""),
        disabled:
          formData.get("disabled") === "on" ||
          formData.get("disabled") === "true",
        featureIds,
      }
      return action(payload)
    },
    { ok: false }
  )

  function toggleFeature(featureId: string, checked: boolean) {
    setSelectedFeatureIds((current) => {
      const next = new Set(current)
      if (checked) next.add(featureId)
      else next.delete(featureId)
      return next
    })
  }

  const errorMessage = state.ok ? undefined : state.formError

  return (
    <form action={formAction} className="flex max-w-3xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{mode === "create" ? "New role" : "Edit role"}</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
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

            {mode === "create" ? (
              <Field>
                <FieldLabel htmlFor="key">Key</FieldLabel>
                <Input
                  id="key"
                  name="key"
                  maxLength={80}
                  aria-invalid={!!fieldErrors(state, "key")}
                />
                <FieldDescription>
                  Optional. Generated from name when blank. Cannot be changed
                  after creation.
                </FieldDescription>
                {fieldErrors(state, "key") ? (
                  <FieldDescription>
                    {fieldErrors(state, "key")}
                  </FieldDescription>
                ) : null}
              </Field>
            ) : (
              <Field>
                <FieldLabel htmlFor="key">Key</FieldLabel>
                <Input
                  id="key"
                  value={initialValue.key ?? ""}
                  readOnly
                  disabled
                />
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                name="description"
                value={description}
                onChange={(event) => setDescription(event.currentTarget.value)}
                maxLength={240}
              />
              {fieldErrors(state, "description") ? (
                <FieldDescription>
                  {fieldErrors(state, "description")}
                </FieldDescription>
              ) : null}
            </Field>

            <Field orientation="horizontal">
              <FieldLabel htmlFor="disabled">Disabled</FieldLabel>
              <Switch
                id="disabled"
                name="disabled"
                checked={disabled}
                onCheckedChange={setDisabled}
              />
              <FieldDescription>
                Disabled roles grant no permissions; existing assignments are
                preserved.
              </FieldDescription>
            </Field>

            <FieldSet>
              <FieldLegend variant="label">Features</FieldLegend>
              <FieldDescription>
                Map this role to seeded application features. Features are
                read-only.
              </FieldDescription>
              <FieldGroup className="gap-3">
                {features.map((feature) => (
                  <Field key={feature.id} orientation="horizontal">
                    <Checkbox
                      id={`feature-${feature.id}`}
                      checked={selectedFeatureIds.has(feature.id)}
                      onCheckedChange={(checked) =>
                        toggleFeature(feature.id, checked === true)
                      }
                    />
                    <FieldLabel
                      htmlFor={`feature-${feature.id}`}
                      className="font-normal"
                    >
                      {feature.name}
                      <span className="text-muted-foreground">
                        {" "}
                        ({feature.key})
                      </span>
                    </FieldLabel>
                  </Field>
                ))}
              </FieldGroup>
              {[...selectedFeatureIds].map((featureId) => (
                <input
                  key={featureId}
                  type="hidden"
                  name="featureIds"
                  value={featureId}
                />
              ))}
            </FieldSet>

            {errorMessage ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage}
              </p>
            ) : null}
            {state.ok ? (
              <p role="status" className="text-sm text-muted-foreground">
                Saved.
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              <SubmitButton mode={mode} />
              <Button
                type="button"
                variant="outline"
                render={<Link href="/admin/roles" />}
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
