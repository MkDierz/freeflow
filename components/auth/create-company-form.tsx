"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { createCompany } from "@/lib/actions/companies"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function CreateCompanyForm() {
  const router = useRouter()
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) return
    setError(null)
    setFieldError(null)
    startTransition(async () => {
      const result = await createCompany({ name })
      if (!result.ok) {
        setFieldError(result.fieldErrors?.name?.[0] ?? null)
        setError(result.formError ?? "Unable to create the company.")
        return
      }
      router.push("/dashboard")
      router.refresh()
    })
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Create your company</CardTitle>
        <CardDescription>
          Your company gets its own blog, finance workspace, members, and roles.
          You will be its admin.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="company-name">Company name</FieldLabel>
              <Input
                id="company-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Acme Studio"
                disabled={isPending}
                required
              />
              {fieldError ? (
                <p role="alert" className="text-sm text-destructive">
                  {fieldError}
                </p>
              ) : null}
            </Field>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={isPending || !name.trim()}>
              {isPending ? "Creating…" : "Create company"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
