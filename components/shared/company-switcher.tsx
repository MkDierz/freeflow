"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Building2Icon } from "lucide-react"

import { FieldCombobox } from "@/components/shared/field-combobox"
import { SidebarMenuButton } from "@/components/ui/sidebar"
import { setActiveCompany } from "@/lib/actions/companies"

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
    if (!companyId || companyId === active.id || isPending) return
    startTransition(async () => {
      const result = await setActiveCompany(companyId)
      if (result.ok) router.refresh()
    })
  }

  if (companies.length <= 1) {
    return (
      <SidebarMenuButton className="data-[slot=sidebar-menu-button]:p-1.5!">
        <Building2Icon className="size-4!" />
        <span className="truncate text-sm font-medium">{active.name}</span>
      </SidebarMenuButton>
    )
  }

  return (
    <FieldCombobox
      aria-label="Active company"
      options={companies.map((company) => ({
        value: company.id,
        label: company.name,
      }))}
      value={active.id}
      onChange={switchTo}
      disabled={isPending}
      className="w-full"
    />
  )
}
