"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"

import {
  updateProfileForm,
  type ProfileActionResult,
} from "@/lib/actions/profile"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

function fieldErrors(state: ProfileActionResult, name: string) {
  if (state.ok) return undefined
  return state.fieldErrors?.[name]?.join(" ")
}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : "Save profile"}
    </Button>
  )
}

export function ProfileForm({
  initialValue,
}: {
  initialValue: { name: string; publicName: string | null; email: string }
}) {
  const router = useRouter()
  const [name, setName] = useState(initialValue.name)
  const [publicName, setPublicName] = useState(initialValue.publicName ?? "")
  const [state, formAction] = useActionState<ProfileActionResult, FormData>(
    updateProfileForm,
    { ok: false }
  )

  useEffect(() => {
    if (state.ok) router.refresh()
  }, [state, router])

  const byline = publicName.trim() || name.trim() || "Your name"
  const errorMessage = state.ok ? undefined : state.formError

  return (
    <Card>
      <CardHeader>
        <CardTitle>Public profile</CardTitle>
        <CardDescription>
          Your full name is used for your account. Your public name is what
          readers see on your posts.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="name">Full name</FieldLabel>
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                required
                maxLength={120}
                autoComplete="name"
                aria-invalid={!!fieldErrors(state, "name")}
                aria-describedby={
                  fieldErrors(state, "name") ? "profile-name-error" : undefined
                }
              />
              {fieldErrors(state, "name") ? (
                <FieldDescription id="profile-name-error">
                  {fieldErrors(state, "name")}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="publicName">Public name</FieldLabel>
              <Input
                id="publicName"
                name="publicName"
                value={publicName}
                onChange={(event) => setPublicName(event.currentTarget.value)}
                placeholder="Leave blank to use your full name"
                maxLength={120}
                aria-invalid={!!fieldErrors(state, "publicName")}
                aria-describedby={
                  fieldErrors(state, "publicName")
                    ? "profile-public-name-error"
                    : "profile-public-name-help"
                }
              />
              {fieldErrors(state, "publicName") ? (
                <FieldDescription id="profile-public-name-error">
                  {fieldErrors(state, "publicName")}
                </FieldDescription>
              ) : (
                <FieldDescription id="profile-public-name-help">
                  Shown on public posts as “Written by {byline}”. Leave blank to
                  use your full name.
                </FieldDescription>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input id="email" value={initialValue.email} disabled />
            </Field>
          </FieldGroup>

          {errorMessage ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
          ) : null}
          {state.ok ? (
            <p role="status" className="text-sm text-muted-foreground">
              Profile saved.
            </p>
          ) : null}
          <SubmitButton />
        </form>
      </CardContent>
    </Card>
  )
}
