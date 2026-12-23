"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { FieldCombobox } from "@/components/shared/field-combobox"
import { setMemberRole } from "@/lib/actions/users"

export type UserRoleOption = {
  id: string
  key: string
  name: string
  disabled: boolean
}

export function UserRolesEditor({
  userId,
  name,
  email,
  roleId,
  roleOptions,
  isCurrentUser,
}: {
  userId: string
  name: string
  email: string
  roleId: string | null
  roleOptions: UserRoleOption[]
  isCurrentUser: boolean
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function updateRole(nextRoleId: string) {
    if (isCurrentUser || isPending || !nextRoleId || nextRoleId === roleId)
      return

    setError(null)
    startTransition(async () => {
      const result = await setMemberRole(userId, nextRoleId)
      if (!result.ok) {
        setError(result.formError ?? "Unable to update member role.")
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <FieldCombobox
        aria-label={`Change role for ${name || email}`}
        options={roleOptions.map((role) => ({
          value: role.id,
          label: role.disabled ? `${role.name} (disabled)` : role.name,
        }))}
        value={roleId ?? ""}
        onChange={updateRole}
        disabled={isCurrentUser || isPending || !roleOptions.length}
        placeholder={isPending ? "Saving…" : "Edit role"}
        className="w-44"
      />
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {isCurrentUser ? (
        <p className="text-xs text-muted-foreground">
          You cannot change your own account roles.
        </p>
      ) : null}
    </div>
  )
}
