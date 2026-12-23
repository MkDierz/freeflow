"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { setMemberRole } from "@/lib/actions/users"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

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
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function updateRole(nextRoleId: string) {
    if (isCurrentUser || isPending || nextRoleId === roleId) return

    setError(null)
    startTransition(async () => {
      const result = await setMemberRole(userId, nextRoleId)
      if (!result.ok) {
        setError(result.formError ?? "Unable to update member role.")
        return
      }
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={<Button type="button" variant="outline" size="sm" />}
        disabled={isCurrentUser || isPending}
        title={
          isCurrentUser
            ? "You cannot change your own account roles."
            : undefined
        }
      >
        {isPending ? "Saving…" : "Edit role"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          {roleOptions.length ? (
            <DropdownMenuRadioGroup
              value={roleId ?? ""}
              onValueChange={updateRole}
            >
              {roleOptions.map((role) => (
                <DropdownMenuRadioItem
                  key={role.id}
                  value={role.id}
                  disabled={isPending}
                >
                  <span className="truncate">
                    {role.name}
                    {role.disabled ? " (disabled)" : ""}
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          ) : (
            <p className="px-1.5 py-1 text-sm text-muted-foreground">
              No roles available.
            </p>
          )}
        </DropdownMenuGroup>
        {error ? (
          <p role="alert" className="px-1.5 py-1 text-xs text-destructive">
            {error}
          </p>
        ) : null}
        {isCurrentUser ? (
          <p className="px-1.5 py-1 text-xs text-muted-foreground">
            You cannot change your own account roles.
          </p>
        ) : null}
        <span className="sr-only">Change role for {name || email}</span>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
