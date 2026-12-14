"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { addMember } from "@/lib/actions/companies"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type AddMemberRoleOption = {
  id: string
  name: string
  disabled: boolean
}

export function AddMemberForm({
  roleOptions,
}: {
  roleOptions: AddMemberRoleOption[]
}) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [roleId, setRoleId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function submit() {
    if (isPending) return
    setError(null)
    startTransition(async () => {
      const result = await addMember(email, roleId)
      if (!result.ok) {
        setError(result.formError ?? "Unable to add the member.")
        return
      }
      setEmail("")
      setRoleId("")
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex flex-col gap-1">
        <p className="font-medium">Add member by email</p>
        <p className="text-sm text-muted-foreground">
          The person must already have a Freeflow account. They will see this
          company in their workspace switcher.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-56 flex-col gap-1.5">
          <Label htmlFor="add-member-email">Email</Label>
          <Input
            id="add-member-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            disabled={isPending}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Role</Label>
          <Select
            value={roleId}
            onValueChange={(next) => setRoleId(next ?? "")}
          >
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Choose a role" />
            </SelectTrigger>
            <SelectContent>
              {roleOptions.map((role) => (
                <SelectItem
                  key={role.id}
                  value={role.id}
                  disabled={role.disabled}
                >
                  {role.name}
                  {role.disabled ? " (disabled)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          onClick={submit}
          disabled={isPending || !email.trim() || !roleId}
        >
          {isPending ? "Adding…" : "Add member"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
