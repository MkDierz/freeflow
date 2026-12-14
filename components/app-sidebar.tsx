"use client"

import * as React from "react"

import {
  CompanySwitcher,
  type SwitcherCompany,
} from "@/components/company-switcher"
import { NavMain, type NavItem } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export function AppSidebar({
  navigation,
  companies,
  activeCompanyId,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  navigation: NavItem[]
  companies: SwitcherCompany[]
  activeCompanyId: string | null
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
        <NavMain navigation={navigation} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  )
}
