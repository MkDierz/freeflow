"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Building2Icon, CheckIcon, ChevronsUpDownIcon } from "lucide-react"

import { setActiveCompany } from "@/lib/actions/companies"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenuButton } from "@/components/ui/sidebar"

export type SwitcherCompany = { id: string; name: string; slug: string }

export function CompanySwitcher({
  companies,
  activeCompanyId,
}: {
  companies: SwitcherCompany[]
  activeCompanyId: string | null
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const active =
    companies.find((company) => company.id === activeCompanyId) ?? companies[0]

  if (!active) return null

  function switchTo(companyId: string) {
    if (companyId === active.id || isPending) return
    startTransition(async () => {
      const result = await setActiveCompany(companyId)
      if (result.ok) router.refresh()
    })
  }

  if (companies.length <= 1) {
    return (
      <SidebarMenuButton className="data-[slot=sidebar-menu-button]:p-1.5!">
        <Building2Icon className="size-5!" />
        <span className="truncate text-base font-semibold">{active.name}</span>
      </SidebarMenuButton>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton className="data-[slot=sidebar-menu-button]:p-1.5!" />
        }
      >
        <Building2Icon className="size-5!" />
        <span className="min-w-0 flex-1 truncate text-left text-base font-semibold">
          {active.name}
        </span>
        <ChevronsUpDownIcon aria-hidden="true" className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuGroup>
          {companies.map((company) => (
            <DropdownMenuItem
              key={company.id}
              onClick={() => switchTo(company.id)}
              disabled={isPending}
            >
              <span className="min-w-0 flex-1 truncate">{company.name}</span>
              {company.id === active.id ? (
                <CheckIcon aria-hidden="true" className="size-4" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
