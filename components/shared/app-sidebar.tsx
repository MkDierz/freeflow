"use client"

import * as React from "react"

import {
  CompanySwitcher,
  type SwitcherCompany,
} from "@/components/shared/company-switcher"
import { NavMain, type NavSection } from "@/components/shared/nav-main"
import { NavUser, type NavUserData } from "@/components/shared/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export function AppSidebar({
  sections,
  companies,
  activeCompanyId,
  user,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  sections: NavSection[]
  companies: SwitcherCompany[]
  activeCompanyId: string | null
  user: NavUserData
}) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <CompanySwitcher
              companies={companies}
              activeCompanyId={activeCompanyId}
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain sections={sections} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  )
}
