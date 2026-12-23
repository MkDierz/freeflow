import { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import { toMoneyString } from "@/lib/finance/money"
import type { PagedResult } from "@/lib/posts/admin"
import {
  readEnum,
  readPageSize,
  readPositiveInteger,
  readSortDirection,
  readString,
  type RawSearchParams,
  type SortDirection,
} from "@/lib/table-query"

export { type PagedResult }

const PAGE_SIZES = [10, 20, 50, 100] as const

function pageResult<TRow>(
  rows: TRow[],
  total: number,
  pageRequested: number,
  pageSize: number
): PagedResult<TRow> {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(pageRequested, 1), pageCount)
  const start = (page - 1) * pageSize
  const from = total === 0 ? 0 : start + 1
  const to = total === 0 ? 0 : Math.min(start + rows.length, total)
  return { rows, total, page, pageSize, pageCount, from, to }
}

type TenantLike = {
  companyId: string
  membershipId: string
  features: string[]
}

function canSeeAllOrders(tenant: TenantLike) {
  return (
    tenant.features.includes("orders") || tenant.features.includes("payments")
  )
}

// ---------------------------------------------------------------------------
// Offerings
// ---------------------------------------------------------------------------

export type OfferingRow = {
  id: string
  title: string
  slug: string
  type: string
  status: string
  price: string
  currency: { code: string; symbol: string; decimalPlaces: number }
  processingTimeDays: number
  orderCount: number
  updatedAt: string
}

export type OfferingsQuery = {
  query: string
  status: "all" | "PUBLISHED" | "DRAFT" | "ARCHIVED"
  type: "all" | "PRODUCT" | "SERVICE" | "BUNDLE"
  sort: "title" | "price" | "updatedAt"
  dir: SortDirection
  page: number
  pageSize: number
}

export function parseOfferingsQuery(
  params: RawSearchParams | URLSearchParams
): OfferingsQuery {
  return {
    query: readString(params, "query", "", 120),
    status: readEnum(
      params,
      "status",
      ["all", "PUBLISHED", "DRAFT", "ARCHIVED"] as const,
      "all"
    ),
    type: readEnum(
      params,
      "type",
      ["all", "PRODUCT", "SERVICE", "BUNDLE"] as const,
      "all"
    ),
    sort: readEnum(
      params,
      "sort",
      ["title", "price", "updatedAt"] as const,
      "updatedAt"
    ),
    dir: readSortDirection(params, "dir", "desc"),
    page: readPositiveInteger(params, "page", 1),
    pageSize: readPageSize(params, "pageSize", 10, PAGE_SIZES),
  }
}

export async function getOfferings(
  query: OfferingsQuery,
  companyId: string
): Promise<PagedResult<OfferingRow>> {
  const where: Prisma.OfferingWhereInput = { companyId }
  if (query.status !== "all") where.status = query.status
  if (query.type !== "all") where.type = query.type
  const search = query.query.trim()
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
      { summary: { contains: search, mode: "insensitive" } },
    ]
  }
  const total = await prisma.offering.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const orderBy: Prisma.OfferingOrderByWithRelationInput[] =
    query.sort === "title"
      ? [{ title: query.dir }, { id: "asc" }]
      : query.sort === "price"
        ? [{ price: query.dir }, { id: "asc" }]
        : [{ updatedAt: query.dir }, { id: "asc" }]

  const offerings = await prisma.offering.findMany({
    where,
    orderBy,
    skip: (page - 1) * query.pageSize,
    take: query.pageSize,
    include: {
      currency: { select: { code: true, symbol: true, decimalPlaces: true } },
      _count: { select: { orders: true } },
    },
  })

  return pageResult(
    offerings.map((o) => ({
      id: o.id,
      title: o.title,
      slug: o.slug,
      type: o.type,
      status: o.status,
      price: toMoneyString(o.price),
      currency: o.currency,
      processingTimeDays: o.processingTimeDays,
      orderCount: o._count.orders,
      updatedAt: o.updatedAt.toISOString(),
    })),
    total,
    page,
    query.pageSize
  )
}

export const offeringInclude = {
  currency: {
    select: { code: true, symbol: true, decimalPlaces: true, isActive: true },
  },
  bundleComponents: {
    include: {
      component: {
        select: { id: true, title: true, type: true, status: true },
      },
    },
    orderBy: { sortOrder: "asc" as const },
  },
  workflowSteps: { orderBy: { sortOrder: "asc" as const } },
  workflowTransitions: { orderBy: { sortOrder: "asc" as const } },
  _count: { select: { orders: true } },
} satisfies Prisma.OfferingInclude

export type OfferingDetail = Prisma.OfferingGetPayload<{
  include: typeof offeringInclude
}>

export async function getOfferingForEdit(
  id: string,
  companyId: string
): Promise<OfferingDetail | null> {
  return prisma.offering.findFirst({
    where: { id, companyId },
    include: offeringInclude,
  })
}

export type CurrencyOption = {
  id: string
  code: string
  symbol: string
  decimalPlaces: number
  isDefault: boolean
}

export async function getActiveCurrencies(): Promise<CurrencyOption[]> {
  return prisma.financeCurrency.findMany({
    where: { isActive: true },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      symbol: true,
      decimalPlaces: true,
      isDefault: true,
    },
  })
}

export async function getComponentOptions(
  companyId: string,
  excludeId?: string
) {
  const offerings = await prisma.offering.findMany({
    where: {
      companyId,
      type: { not: "BUNDLE" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    orderBy: { title: "asc" },
    select: { id: true, title: true, type: true, status: true },
  })
  return offerings
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export type OrderRow = {
  id: string
  offeringTitle: string
  offeringType: string
  clientName: string
  totalAmount: string
  currency: { code: string; symbol: string; decimalPlaces: number }
  status: string
  paymentStatus: string
  currentStepName: string | null
  projectManagerName: string | null
  createdAt: string
}

export type OrdersQuery = {
  query: string
  status: "all" | "BOOKED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED"
  paymentStatus: "all" | "UNPAID" | "PAYMENT_CLAIMED" | "PAID" | "REFUNDED"
  type: "all" | "PRODUCT" | "SERVICE" | "BUNDLE"
  step: string
  sort: "createdAt" | "totalAmount" | "updatedAt"
  dir: SortDirection
  page: number
  pageSize: number
}

export function parseOrdersQuery(
  params: RawSearchParams | URLSearchParams
): OrdersQuery {
  return {
    query: readString(params, "query", "", 120),
    status: readEnum(
      params,
      "status",
      ["all", "BOOKED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const,
      "all"
    ),
    paymentStatus: readEnum(
      params,
      "paymentStatus",
      ["all", "UNPAID", "PAYMENT_CLAIMED", "PAID", "REFUNDED"] as const,
      "all"
    ),
    type: readEnum(
      params,
      "type",
      ["all", "PRODUCT", "SERVICE", "BUNDLE"] as const,
      "all"
    ),
    step: readString(params, "step", "", 120),
    sort: readEnum(
      params,
      "sort",
      ["createdAt", "totalAmount", "updatedAt"] as const,
      "createdAt"
    ),
    dir: readSortDirection(params, "dir", "desc"),
    page: readPositiveInteger(params, "page", 1),
    pageSize: readPageSize(params, "pageSize", 10, PAGE_SIZES),
  }
}

function staffOrderScope(tenant: TenantLike): Prisma.OrderWhereInput {
  if (canSeeAllOrders(tenant)) return {}
  // Tasks-only members (workers) see orders they are PM of, are assigned a
  // step on, or have an assigned task on.
  return {
    OR: [
      { projectManagerMembershipId: tenant.membershipId },
      { steps: { some: { assigneeMembershipId: tenant.membershipId } } },
      { tasks: { some: { assigneeMembershipId: tenant.membershipId } } },
    ],
  }
}

export async function getStaffOrders(
  query: OrdersQuery,
  tenant: TenantLike
): Promise<PagedResult<OrderRow>> {
  const where: Prisma.OrderWhereInput = {
    companyId: tenant.companyId,
    ...staffOrderScope(tenant),
  }
  if (query.status !== "all") where.status = query.status
  if (query.paymentStatus !== "all") where.paymentStatus = query.paymentStatus
  if (query.type !== "all") where.offeringType = query.type
  const search = query.query.trim()
  if (search) {
    where.AND = [
      {
        OR: [
          { offeringTitle: { contains: search, mode: "insensitive" } },
          {
            client: { displayName: { contains: search, mode: "insensitive" } },
          },
          { client: { email: { contains: search, mode: "insensitive" } } },
          { id: { contains: search, mode: "insensitive" } },
        ],
      },
    ]
  }
  if (query.step.trim()) {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      {
        steps: {
          some: {
            status: "ACTIVE",
            name: { contains: query.step.trim(), mode: "insensitive" },
          },
        },
      },
    ]
  }

  const total = await prisma.order.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const orderBy: Prisma.OrderOrderByWithRelationInput[] =
    query.sort === "totalAmount"
      ? [{ totalAmount: query.dir }, { id: "asc" }]
      : query.sort === "updatedAt"
        ? [{ updatedAt: query.dir }, { id: "asc" }]
        : [{ createdAt: query.dir }, { id: "asc" }]

  const orders = await prisma.order.findMany({
    where,
    orderBy,
    skip: (page - 1) * query.pageSize,
    take: query.pageSize,
    include: {
      currency: { select: { code: true, symbol: true, decimalPlaces: true } },
      client: { select: { displayName: true } },
      projectManager: {
        include: { user: { select: { name: true, publicName: true } } },
      },
      steps: {
        where: { status: "ACTIVE" },
        select: { name: true },
        take: 1,
      },
    },
  })

  return pageResult(
    orders.map((o) => ({
      id: o.id,
      offeringTitle: o.offeringTitle,
      offeringType: o.offeringType,
      clientName: o.client.displayName,
      totalAmount: toMoneyString(o.totalAmount),
      currency: o.currency,
      status: o.status,
      paymentStatus: o.paymentStatus,
      currentStepName: o.steps[0]?.name ?? null,
      projectManagerName:
        o.projectManager?.user.publicName ??
        o.projectManager?.user.name ??
        null,
      createdAt: o.createdAt.toISOString(),
    })),
    total,
    page,
    query.pageSize
  )
}

export const orderDetailInclude = {
  currency: {
    select: { code: true, symbol: true, decimalPlaces: true },
  },
  client: true,
  offering: { select: { id: true, title: true, slug: true, status: true } },
  financeTransaction: {
    include: {
      wallet: { select: { id: true, name: true } },
      category: { select: { id: true, name: true } },
    },
  },
  projectManager: {
    include: { user: { select: { id: true, name: true, publicName: true } } },
  },
  createdBy: {
    include: { user: { select: { name: true, publicName: true } } },
  },
  bundleLines: { orderBy: { sortOrder: "asc" as const } },
  steps: {
    include: {
      assignee: {
        include: { user: { select: { name: true, publicName: true } } },
      },
      transitionsFrom: { orderBy: { sortOrder: "asc" as const } },
    },
    orderBy: { sortOrder: "asc" as const },
  },
  tasks: {
    include: {
      assignee: {
        include: { user: { select: { name: true, publicName: true } } },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  },
  history: { orderBy: { createdAt: "desc" as const }, take: 50 },
} satisfies Prisma.OrderInclude

export type OrderDetail = Prisma.OrderGetPayload<{
  include: typeof orderDetailInclude
}>

export async function getStaffOrder(
  id: string,
  tenant: TenantLike
): Promise<OrderDetail | null> {
  return prisma.order.findFirst({
    where: { id, companyId: tenant.companyId, ...staffOrderScope(tenant) },
    include: orderDetailInclude,
  })
}

export async function getCompanyMembers(companyId: string) {
  const memberships = await prisma.companyMembership.findMany({
    where: {
      companyId,
      disabled: false,
      user: { disabled: false },
      role: { disabled: false },
      company: { disabled: false },
    },
    include: {
      user: { select: { id: true, name: true, publicName: true, email: true } },
      role: { select: { key: true, name: true } },
    },
    orderBy: { user: { name: "asc" } },
  })
  return memberships.map((m) => ({
    id: m.id,
    userId: m.user.id,
    label: `${m.user.publicName ?? m.user.name} (${m.role.name})`,
    email: m.user.email,
    roleKey: m.role.key,
  }))
}

export async function getPaymentOptions(companyId: string, currencyId: string) {
  const [wallets, categories, settings] = await Promise.all([
    prisma.financeWallet.findMany({
      where: { companyId, currencyId, archivedAt: null },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
      select: { id: true, name: true, isMain: true },
    }),
    prisma.financeCategory.findMany({
      where: { OR: [{ companyId }, { companyId: null }] },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true, parentId: true },
    }),
    prisma.companyCommerceSettings.findUnique({
      where: { companyId },
      select: { defaultSalesWalletId: true, defaultSalesCategoryId: true },
    }),
  ])
  return { wallets, categories, settings }
}

export async function getSettingsFormData(companyId: string) {
  const [settings, wallets, categories] = await Promise.all([
    prisma.companyCommerceSettings.findUnique({ where: { companyId } }),
    prisma.financeWallet.findMany({
      where: { companyId, archivedAt: null },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        isMain: true,
        currency: { select: { code: true } },
      },
    }),
    prisma.financeCategory.findMany({
      where: { OR: [{ companyId }, { companyId: null }] },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true, parentId: true },
    }),
  ])
  return { settings, wallets, categories }
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export type TaskRow = {
  id: string
  title: string
  status: string
  priority: string
  isRequired: boolean
  orderId: string
  offeringTitle: string
  clientName: string
  orderStatus: string
  stepName: string | null
  parentTitle: string | null
  assigneeName: string | null
  dueAt: string | null
  overdue: boolean
}

export type TasksQuery = {
  query: string
  scope: "mine" | "all" | "blocked" | "overdue" | "unassigned"
  status: "all" | "TODO" | "IN_PROGRESS" | "BLOCKED" | "DONE" | "CANCELLED"
  page: number
  pageSize: number
}

export function parseTasksQuery(
  params: RawSearchParams | URLSearchParams
): TasksQuery {
  return {
    query: readString(params, "query", "", 120),
    scope: readEnum(
      params,
      "scope",
      ["mine", "all", "blocked", "overdue", "unassigned"] as const,
      "mine"
    ),
    status: readEnum(
      params,
      "status",
      ["all", "TODO", "IN_PROGRESS", "BLOCKED", "DONE", "CANCELLED"] as const,
      "all"
    ),
    page: readPositiveInteger(params, "page", 1),
    pageSize: readPageSize(params, "pageSize", 10, PAGE_SIZES),
  }
}

export async function getStaffTasks(
  query: TasksQuery,
  tenant: TenantLike
): Promise<PagedResult<TaskRow>> {
  const seesAll = canSeeAllOrders(tenant)
  const where: Prisma.OrderTaskWhereInput = { companyId: tenant.companyId }
  if (!seesAll || query.scope === "mine") {
    where.assigneeMembershipId = tenant.membershipId
  }
  if (query.scope === "blocked") where.status = "BLOCKED"
  if (query.scope === "unassigned") where.assigneeMembershipId = null
  if (query.scope === "overdue") {
    where.dueAt = { lt: new Date() }
    where.status = { notIn: ["DONE", "CANCELLED"] }
  }
  if (query.status !== "all") where.status = query.status
  const search = query.query.trim()
  if (search) {
    where.AND = [
      {
        OR: [
          { title: { contains: search, mode: "insensitive" } },
          {
            order: { offeringTitle: { contains: search, mode: "insensitive" } },
          },
          {
            order: {
              client: {
                displayName: { contains: search, mode: "insensitive" },
              },
            },
          },
        ],
      },
    ]
  }

  const total = await prisma.orderTask.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const now = new Date()
  const tasks = await prisma.orderTask.findMany({
    where,
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    skip: (page - 1) * query.pageSize,
    take: query.pageSize,
    include: {
      order: {
        select: {
          offeringTitle: true,
          status: true,
          client: { select: { displayName: true } },
        },
      },
      orderStep: { select: { name: true } },
      parentTask: { select: { title: true } },
      assignee: {
        include: { user: { select: { name: true, publicName: true } } },
      },
    },
  })

  return pageResult(
    tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      isRequired: t.isRequired,
      orderId: t.orderId,
      offeringTitle: t.order.offeringTitle,
      clientName: t.order.client.displayName,
      orderStatus: t.order.status,
      stepName: t.orderStep?.name ?? null,
      parentTitle: t.parentTask?.title ?? null,
      assigneeName:
        t.assignee?.user.publicName ?? t.assignee?.user.name ?? null,
      dueAt: t.dueAt?.toISOString() ?? null,
      overdue:
        Boolean(t.dueAt) &&
        t.dueAt! < now &&
        t.status !== "DONE" &&
        t.status !== "CANCELLED",
    })),
    total,
    page,
    query.pageSize
  )
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

export type ClientRow = {
  id: string
  displayName: string
  email: string | null
  phone: string | null
  hasAccount: boolean
  orderCount: number
  lastOrderAt: string | null
}

export async function getClients(
  query: string,
  companyId: string,
  page: number,
  pageSize: number
): Promise<PagedResult<ClientRow>> {
  const where: Prisma.CompanyClientWhereInput = { companyId }
  const search = query.trim()
  if (search) {
    where.OR = [
      { displayName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ]
  }
  const total = await prisma.companyClient.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(page, 1), pageCount)
  const clients = await prisma.companyClient.findMany({
    where,
    orderBy: [{ displayName: "asc" }],
    skip: (safePage - 1) * pageSize,
    take: pageSize,
    include: {
      _count: { select: { orders: true } },
      orders: {
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
        take: 1,
      },
    },
  })
  return pageResult(
    clients.map((c) => ({
      id: c.id,
      displayName: c.displayName,
      email: c.email,
      phone: c.phone,
      hasAccount: Boolean(c.userId),
      orderCount: c._count.orders,
      lastOrderAt: c.orders[0]?.createdAt.toISOString() ?? null,
    })),
    total,
    safePage,
    pageSize
  )
}

// ---------------------------------------------------------------------------
// Public storefront
// ---------------------------------------------------------------------------

export type StoreCompany = {
  id: string
  name: string
  slug: string
  disabled: boolean
  settings: {
    storeVisibility: string
    storeDisplayName: string | null
    storeDescription: string | null
    paymentInstructions: string | null
  } | null
}

/** Lightweight shop visibility info for admin "View public" links. */
export async function getCompanyShopInfo(companyId: string) {
  return prisma.company.findUnique({
    where: { id: companyId },
    select: {
      slug: true,
      disabled: true,
      commerceSettings: { select: { storeVisibility: true } },
    },
  })
}

export async function resolveCompanyStore(
  slug: string,
  viewerUserId?: string | null
): Promise<StoreCompany | null> {
  const company = await prisma.company.findUnique({
    where: { slug },
    include: {
      commerceSettings: {
        select: {
          storeVisibility: true,
          storeDisplayName: true,
          storeDescription: true,
          paymentInstructions: true,
        },
      },
    },
  })
  if (!company || company.disabled) return null
  const settings = company.commerceSettings
  if (!settings || settings.storeVisibility === "DISABLED") return null
  if (settings.storeVisibility === "PUBLIC") {
    return {
      id: company.id,
      name: company.name,
      slug: company.slug,
      disabled: company.disabled,
      settings,
    }
  }
  // PRIVATE: signed-in company members and existing clients of this company.
  if (!viewerUserId) return null
  const [membership, client] = await Promise.all([
    prisma.companyMembership.findFirst({
      where: {
        userId: viewerUserId,
        companyId: company.id,
        disabled: false,
        company: { disabled: false },
        user: { disabled: false },
      },
      select: { id: true },
    }),
    prisma.companyClient.findFirst({
      where: { companyId: company.id, userId: viewerUserId },
      select: { id: true },
    }),
  ])
  if (!membership && !client) return null
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    disabled: company.disabled,
    settings,
  }
}

export function storeDisplayName(store: StoreCompany): string {
  return store.settings?.storeDisplayName?.trim() || store.name
}

export type PublicOffering = {
  id: string
  title: string
  slug: string
  type: string
  summary: string
  description: string
  coverImage: string | null
  coverImageAlt: string | null
  price: string
  currency: { code: string; symbol: string; decimalPlaces: number }
  processingTimeDays: number
  processingTimeLabel: string | null
  isFeatured: boolean
  updatedAt: string
  components: Array<{ name: string; quantity: number }>
  clientSteps: string[]
}

const publicOfferingInclude = {
  currency: { select: { code: true, symbol: true, decimalPlaces: true } },
  bundleComponents: {
    include: { component: { select: { title: true } } },
    orderBy: { sortOrder: "asc" as const },
  },
  workflowSteps: {
    where: { clientVisible: true },
    orderBy: { sortOrder: "asc" as const },
    select: { name: true },
  },
} satisfies Prisma.OfferingInclude

function toPublicOffering(
  o: Prisma.OfferingGetPayload<{ include: typeof publicOfferingInclude }>
): PublicOffering {
  return {
    id: o.id,
    title: o.title,
    slug: o.slug,
    type: o.type,
    summary: o.summary,
    description: o.description,
    coverImage: o.coverImage,
    coverImageAlt: o.coverImageAlt,
    price: toMoneyString(o.price),
    currency: o.currency,
    processingTimeDays: o.processingTimeDays,
    processingTimeLabel: o.processingTimeLabel,
    isFeatured: o.isFeatured,
    updatedAt: o.updatedAt.toISOString(),
    components: o.bundleComponents.map((c) => ({
      name: c.component.title,
      quantity: c.quantity,
    })),
    clientSteps: o.workflowSteps.map((s) => s.name),
  }
}

export async function getPublicOfferings(
  companyId: string,
  query: string,
  type: string
): Promise<PublicOffering[]> {
  const where: Prisma.OfferingWhereInput = {
    companyId,
    status: "PUBLISHED",
    company: { disabled: false },
  }
  if (type === "PRODUCT" || type === "SERVICE" || type === "BUNDLE") {
    where.type = type
  }
  const search = query.trim()
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { summary: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
    ]
  }
  const offerings = await prisma.offering.findMany({
    where,
    orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { title: "asc" }],
    include: publicOfferingInclude,
  })
  return offerings.map(toPublicOffering)
}

export async function getPublicOffering(
  companyId: string,
  slug: string
): Promise<PublicOffering | null> {
  const offering = await prisma.offering.findFirst({
    where: { companyId, slug, status: "PUBLISHED" },
    include: publicOfferingInclude,
  })
  return offering ? toPublicOffering(offering) : null
}

export async function getPublicStoreCompaniesForSitemap() {
  return prisma.company.findMany({
    where: {
      disabled: false,
      commerceSettings: { storeVisibility: "PUBLIC" },
    },
    select: { slug: true },
  })
}

export async function getPublishedOfferingsForSitemap() {
  return prisma.offering.findMany({
    where: {
      status: "PUBLISHED",
      company: {
        disabled: false,
        commerceSettings: { storeVisibility: "PUBLIC" },
      },
    },
    orderBy: { updatedAt: "desc" },
    select: {
      slug: true,
      updatedAt: true,
      company: { select: { slug: true } },
    },
  })
}

// ---------------------------------------------------------------------------
// Client portal (independent of tenant/active-company context)
// ---------------------------------------------------------------------------

export async function getClientOrders(userId: string) {
  const orders = await prisma.order.findMany({
    where: { buyerUserId: userId },
    orderBy: { createdAt: "desc" },
    include: {
      currency: { select: { code: true, symbol: true, decimalPlaces: true } },
      company: { select: { slug: true, name: true } },
      steps: {
        where: { status: "ACTIVE" },
        select: { name: true, clientVisible: true },
        take: 1,
      },
    },
  })
  return orders.map((o) => ({
    id: o.id,
    offeringTitle: o.offeringTitle,
    offeringType: o.offeringType,
    companyName: o.company.name,
    companySlug: o.company.slug,
    totalAmount: toMoneyString(o.totalAmount),
    currency: o.currency,
    status: o.status,
    paymentStatus: o.paymentStatus,
    currentStepName: o.steps[0]?.clientVisible ? o.steps[0].name : null,
    createdAt: o.createdAt.toISOString(),
  }))
}

export async function getClientOrder(id: string, userId: string) {
  return prisma.order.findFirst({
    where: { id, buyerUserId: userId },
    include: {
      ...orderDetailInclude,
      company: { select: { slug: true, name: true } },
    },
  })
}
