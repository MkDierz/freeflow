import {
  Building2Icon,
  CoinsIcon,
  ContactRoundIcon,
  FileTextIcon,
  FolderTreeIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  ListIcon,
  PackageIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  TagIcon,
  TagsIcon,
  UsersIcon,
  WalletIcon,
  WorkflowIcon,
} from "lucide-react"

import { AppSidebar } from "@/components/shared/app-sidebar"
import type { NavSection } from "@/components/shared/nav-main"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import {
  getTenantContext,
  getUserCompanies,
  isPlatformAdmin,
  requireSession,
} from "@/lib/auth/session"

const NAVIGATION_SECTIONS: NavSection[] = [
  {
    label: "Workspace",
    items: [
      {
        title: "Dashboard",
        url: "/dashboard",
        featureKey: "dashboard",
        icon: <LayoutDashboardIcon />,
      },
    ],
  },
  {
    label: "Content",
    items: [
      {
        title: "Posts",
        url: "/admin/posts",
        featureKey: "posts",
        icon: <FileTextIcon />,
      },
      {
        title: "Tags",
        url: "/admin/tags",
        featureKey: "tags",
        icon: <TagsIcon />,
      },
    ],
  },
  {
    label: "Commerce",
    items: [
      {
        title: "Offerings",
        url: "/admin/offerings",
        featureKey: "offerings",
        icon: <PackageIcon />,
      },
      {
        title: "Workflows",
        url: "/admin/workflows",
        featureKey: "offerings",
        icon: <WorkflowIcon />,
      },
      {
        title: "Orders",
        url: "/admin/orders",
        featureKey: "orders",
        featureKeys: ["orders", "tasks", "payments"],
        icon: <ShoppingBagIcon />,
      },
      {
        title: "My Tasks",
        url: "/admin/tasks",
        featureKey: "tasks",
        icon: <ListChecksIcon />,
      },
      {
        title: "Clients",
        url: "/admin/clients",
        featureKey: "orders",
        icon: <ContactRoundIcon />,
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        title: "Overview",
        url: "/finance",
        featureKey: "finance",
        icon: <WalletIcon />,
      },
      {
        title: "Categories",
        url: "/admin/finance/categories",
        featureKey: "finance-admin",
        icon: <FolderTreeIcon />,
      },
      {
        title: "Tags",
        url: "/admin/finance/tags",
        featureKey: "finance-admin",
        icon: <TagIcon />,
      },
    ],
  },
  {
    label: "Access",
    items: [
      {
        title: "Members",
        url: "/admin/members",
        featureKey: "users",
        icon: <UsersIcon />,
      },
      {
        title: "Roles",
        url: "/admin/roles",
        featureKey: "roles",
        icon: <ShieldCheckIcon />,
      },
      {
        title: "Company Settings",
        url: "/admin/company",
        featureKey: "company-settings",
        icon: <Building2Icon />,
      },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        title: "Companies",
        url: "/platform/companies",
        featureKey: "platform",
        platformOnly: true,
        icon: <Building2Icon />,
      },
      {
        title: "Features",
        url: "/platform/features",
        featureKey: "platform",
        platformOnly: true,
        icon: <ListIcon />,
      },
      {
        title: "Currencies",
        url: "/platform/currencies",
        featureKey: "platform",
        platformOnly: true,
        icon: <CoinsIcon />,
      },
    ],
  },
]

export default async function PrivateLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const session = await requireSession()
  const tenant = await getTenantContext()
  const [companies, platform] = await Promise.all([
    getUserCompanies(session.user.id),
    isPlatformAdmin(session.user.id),
  ])
  const enabledFeatures = new Set(tenant?.features ?? [])
  const sections = NAVIGATION_SECTIONS.map((section) => ({
    label: section.label,
    items: section.items.filter((item) =>
      item.platformOnly
        ? platform
        : tenant !== null &&
          (item.featureKeys?.length
            ? item.featureKeys.some((key) => enabledFeatures.has(key))
            : enabledFeatures.has(item.featureKey))
    ),
  })).filter((section) => section.items.length > 0)

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 64)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <AppSidebar
        variant="inset"
        sections={sections}
        companies={companies}
        activeCompanyId={tenant?.companyId ?? null}
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image,
        }}
      />
      <SidebarInset className="min-w-0">{children}</SidebarInset>
    </SidebarProvider>
  )
}
