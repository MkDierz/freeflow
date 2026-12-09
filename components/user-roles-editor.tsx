"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { setUserRoles } from "@/lib/actions/users"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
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
  roleIds,
  roleOptions,
  isCurrentUser,
}: {
  userId: string
  name: string
  email: string
  roleIds: string[]
  roleOptions: UserRoleOption[]
  isCurrentUser: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const selectedRoleIds = new Set(roleIds)

  function updateRole(roleId: string, checked: boolean) {
    if (isCurrentUser || isPending) return

    const nextRoleIds = checked
      ? [...roleIds, roleId]
      : roleIds.filter((id) => id !== roleId)
    const uniqueRoleIds = [...new Set(nextRoleIds)]

    setError(null)
    startTransition(async () => {
      const result = await setUserRoles(userId, uniqueRoleIds)
      if (!result.ok) {
        setError(result.formError ?? "Unable to update user roles.")
        return
      }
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
        {isPending ? "Saving…" : "Edit roles"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          {roleOptions.length ? (
            roleOptions.map((role) => (
              <DropdownMenuCheckboxItem
                key={role.id}
                checked={selectedRoleIds.has(role.id)}
                disabled={isPending}
                closeOnClick={false}
                onCheckedChange={(checked) => updateRole(role.id, checked)}
              >
                <span className="truncate">
                  {role.name}
                  {role.disabled ? " (disabled)" : ""}
                </span>
              </DropdownMenuCheckboxItem>
            ))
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
        <span className="sr-only">Change roles for {name || email}</span>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
