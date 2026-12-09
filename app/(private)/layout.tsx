import {
  CoinsIcon,
  FileTextIcon,
  FolderTreeIcon,
  LayoutDashboardIcon,
  ListIcon,
  ShieldCheckIcon,
  TagIcon,
  TagsIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react"

import { AppSidebar } from "@/components/app-sidebar"
import type { NavItem } from "@/components/nav-main"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { getPermissions, requireSession } from "@/lib/auth-session"

const NAVIGATION: NavItem[] = [
  {
    title: "Dashboard",
    url: "/dashboard",
    featureKey: "dashboard",
    icon: <LayoutDashboardIcon />,
  },
  {
    title: "Finance",
    url: "/finance",
    featureKey: "finance",
    always: true,
    icon: <WalletIcon />,
  },
  {
    title: "Posts",
    url: "/admin/posts",
    featureKey: "posts",
    icon: <FileTextIcon />,
  },
  { title: "Tags", url: "/admin/tags", featureKey: "tags", icon: <TagsIcon /> },
  {
    title: "User Management",
    url: "/admin/users",
    featureKey: "users",
    icon: <UsersIcon />,
  },
  {
    title: "Role Management",
    url: "/admin/roles",
    featureKey: "roles",
    icon: <ShieldCheckIcon />,
  },
  {
    title: "Feature Management",
    url: "/admin/features",
    featureKey: "features",
    icon: <ListIcon />,
  },
  {
    title: "Finance Currencies",
    url: "/admin/finance/currencies",
    featureKey: "finance-admin",
    icon: <CoinsIcon />,
  },
  {
    title: "Finance Categories",
    url: "/admin/finance/categories",
    featureKey: "finance-admin",
    icon: <FolderTreeIcon />,
  },
  {
    title: "Finance Tags",
    url: "/admin/finance/tags",
    featureKey: "finance-admin",
    icon: <TagIcon />,
  },
]

export default async function PrivateLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const session = await requireSession()
  const permissions = await getPermissions(session.user.id)
  const enabledFeatures = new Set(permissions.features)
  const navigation = NAVIGATION.filter(
    (item) => item.always || enabledFeatures.has(item.featureKey)
  )

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 64)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <AppSidebar variant="inset" navigation={navigation} />
      <SidebarInset className="min-w-0">{children}</SidebarInset>
    </SidebarProvider>
  )
}
