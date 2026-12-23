"use client"

import type { ReactNode } from "react"
import Link from "next/link"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export type NavItem = {
  title: string
  url: string
  featureKey: string
  /** Visible when the user has ANY of these features (defaults to featureKey). */
  featureKeys?: readonly string[]
  icon: ReactNode
  group?: string
  /** Platform super-admin only (above company tenancy). */
  platformOnly?: boolean
}

export function NavMain({ navigation }: { navigation: NavItem[] }) {
  return (
    <SidebarGroup>
      <SidebarGroupContent className="flex flex-col gap-2">
        <SidebarMenu>
          {navigation.map((item) => (
            <SidebarMenuItem key={`${item.title}-${item.url}`}>
              <SidebarMenuButton
                tooltip={item.title}
                render={<Link href={item.url} />}
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
