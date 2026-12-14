import { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import type { FinanceScope } from "@/lib/finance/ledger"
import { toMoneyString, type FinanceCurrencyLike } from "@/lib/finance/money"
import { formatCategoryName } from "@/lib/finance/normalize"
import {
  getCurrentMonthRange,
  parseDateKeyEndExclusive,
  parseDateKeyStart,
} from "@/lib/finance/time"
import type { PagedResult } from "@/lib/admin-blog-data"
import {
  readEnum,
  readMultiParam,
  readPageSize,
  readPositiveInteger,
  readSortDirection,
  readString,
  type RawSearchParams,
  type SortDirection,
} from "@/lib/table-query"

export { formatCategoryName }

export type FinanceCurrencyRow = FinanceCurrencyLike & {
  id: string
  name: string
}

export type FinanceWalletRow = {
  id: string
  name: string
  isMain: boolean
  archivedAt: string | null
  balance: string
  initialBalance: string
  currency: FinanceCurrencyRow
  transactionCount: number
  createdAt: string
  updatedAt: string
}

export type UserCategoryRow = {
  id: string
  name: string
  displayName: string
  parentId: string | null
  parentDisplayName: string | null
  isSystem: boolean
  isHidden: boolean
  transactionCount: number
}

export type CategoryTreeNode = UserCategoryRow & {
  children: UserCategoryRow[]
}

export type FinanceTagOption = { id: string; slug: string }

export type FinanceTransactionRow = {
  id: string
  type: string
  direction: string
  amount: string
  walletId: string
  walletName: string
  currency: FinanceCurrencyRow
  categoryId: string
  categoryName: string
  categoryParentName: string | null
  tags: FinanceTagOption[]
  note: string | null
  occurredAt: string
  createdAt: string
  transferGroupId: string | null
}

export type FinanceCurrencySummary = {
  currency: FinanceCurrencyRow
  income: string
  expense: string
  net: string
  adjustmentIn: string
  adjustmentOut: string
  transferIn: string
  transferOut: string
}

export type FinanceTransactionForEdit = {
  kind: "single" | "adjustment" | "transfer"
  id: string
  type: string
  direction: string
  amount: string
  walletId: string
  walletName: string
  currency: FinanceCurrencyRow
  categoryId: string
  categoryName: string
  note: string | null
  occurredAt: string
  tags: string[]
  transfer: {
    sourceLegId: string
    destinationLegId: string
    sourceWalletId: string
    sourceWalletName: string
    sourceCurrency: FinanceCurrencyRow
    destinationWalletId: string
    destinationWalletName: string
    destinationCurrency: FinanceCurrencyRow
    sourceAmount: string
    destinationAmount: string
  } | null
}

function currencyRow(currency: {
  id: string
  code: string
  name: string
  symbol: string
  decimalPlaces: number
}): FinanceCurrencyRow {
  return {
    id: currency.id,
    code: currency.code,
    name: currency.name,
    symbol: currency.symbol,
    decimalPlaces: currency.decimalPlaces,
  }
}

function walletRow(wallet: {
  id: string
  name: string
  isMain: boolean
  archivedAt: Date | null
  balance: Prisma.Decimal
  initialBalance: Prisma.Decimal
  currency: {
    id: string
    code: string
    name: string
    symbol: string
    decimalPlaces: number
  }
  _count: { transactions: number }
  createdAt: Date
  updatedAt: Date
}): FinanceWalletRow {
  return {
    id: wallet.id,
    name: wallet.name,
    isMain: wallet.isMain,
    archivedAt: wallet.archivedAt?.toISOString() ?? null,
    balance: toMoneyString(wallet.balance),
    initialBalance: toMoneyString(wallet.initialBalance),
    currency: currencyRow(wallet.currency),
    transactionCount: wallet._count.transactions,
    createdAt: wallet.createdAt.toISOString(),
    updatedAt: wallet.updatedAt.toISOString(),
  }
}

export async function getFinanceWallets(
  scope: FinanceScope
): Promise<FinanceWalletRow[]> {
  const wallets = await prisma.financeWallet.findMany({
    where: { companyId: scope.companyId },
    orderBy: [{ archivedAt: "asc" }, { createdAt: "asc" }],
    include: {
      currency: true,
      _count: { select: { transactions: true } },
    },
  })
  return wallets.map(walletRow)
}

export async function getFinanceWalletForEdit(
  scope: FinanceScope,
  id: string
): Promise<FinanceWalletRow | null> {
  const wallet = await prisma.financeWallet.findFirst({
    where: { id, companyId: scope.companyId },
    include: {
      currency: true,
      _count: { select: { transactions: true } },
    },
  })
  return wallet ? walletRow(wallet) : null
}

export async function getActiveCurrencies(): Promise<FinanceCurrencyRow[]> {
  const currencies = await prisma.financeCurrency.findMany({
    where: { isActive: true },
    orderBy: { code: "asc" },
  })
  return currencies.map(currencyRow)
}

export async function getUserCategories(
  scope: FinanceScope
): Promise<UserCategoryRow[]> {
  const [categories, links, counts] = await Promise.all([
    prisma.financeCategory.findMany({
      where: {
        OR: [{ companyId: scope.companyId }, { companyId: null }],
      },
      include: { parent: true },
      orderBy: { name: "asc" },
    }),
    prisma.membershipFinanceCategory.findMany({
      where: { membershipId: scope.membershipId },
      select: { categoryId: true, isHidden: true },
    }),
    prisma.financeTransaction.groupBy({
      by: ["categoryId"],
      where: { companyId: scope.companyId },
      _count: { _all: true },
    }),
  ])
  const countByCategory = new Map(
    counts.map((row) => [row.categoryId, row._count._all])
  )
  const hiddenByCategory = new Map(
    links.map((link) => [link.categoryId, link.isHidden])
  )

  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    displayName: formatCategoryName(category.name),
    parentId: category.parentId,
    parentDisplayName: category.parent
      ? formatCategoryName(category.parent.name)
      : null,
    isSystem: category.isSystem,
    isHidden: hiddenByCategory.get(category.id) ?? false,
    transactionCount: countByCategory.get(category.id) ?? 0,
  }))
}

/**
 * Visible category tree for pickers: hidden categories are excluded, as are
 * subcategories whose parent is hidden for this user.
 */
export function buildVisibleCategoryTree(
  rows: UserCategoryRow[]
): CategoryTreeNode[] {
  const hiddenIds = new Set(
    rows.filter((row) => row.isHidden).map((row) => row.id)
  )
  const visible = rows.filter(
    (row) =>
      !row.isHidden && (row.parentId === null || !hiddenIds.has(row.parentId))
  )
  const byDisplay = (a: UserCategoryRow, b: UserCategoryRow) =>
    a.displayName.localeCompare(b.displayName)

  const roots: CategoryTreeNode[] = visible
    .filter((row) => row.parentId === null)
    .sort(byDisplay)
    .map((row) => ({ ...row, children: [] }))
  const rootById = new Map(roots.map((root) => [root.id, root]))

  for (const row of visible) {
    if (row.parentId === null) continue
    rootById.get(row.parentId)?.children.push(row)
  }
  for (const root of roots) root.children.sort(byDisplay)
  return roots
}

export async function getUserFinanceTags(
  scope: FinanceScope
): Promise<FinanceTagOption[]> {
  const tags = await prisma.financeTag.findMany({
    where: {
      OR: [{ companyId: scope.companyId }, { companyId: null }],
    },
    orderBy: { slug: "asc" },
    select: { id: true, slug: true },
  })
  return tags.map((tag) => ({ id: tag.id, slug: tag.slug }))
}

export async function getFinanceTransactionForEdit(
  scope: FinanceScope,
  id: string
): Promise<FinanceTransactionForEdit | null> {
  const transaction = await prisma.financeTransaction.findFirst({
    where: { id, companyId: scope.companyId },
    include: {
      wallet: { include: { currency: true } },
      category: true,
      tags: { include: { tag: true }, orderBy: { tag: { slug: "asc" } } },
    },
  })
  if (!transaction) return null

  const base = {
    id: transaction.id,
    type: transaction.type,
    direction: transaction.direction,
    amount: toMoneyString(transaction.amount),
    walletId: transaction.wallet.id,
    walletName: transaction.wallet.name,
    currency: currencyRow(transaction.wallet.currency),
    categoryId: transaction.categoryId,
    categoryName: formatCategoryName(transaction.category.name),
    note: transaction.note,
    occurredAt: transaction.occurredAt.toISOString(),
    tags: transaction.tags.map((item) => item.tag.slug),
  }

  if (transaction.transferGroupId) {
    const legs = await prisma.financeTransaction.findMany({
      where: {
        transferGroupId: transaction.transferGroupId,
        companyId: scope.companyId,
      },
      include: { wallet: { include: { currency: true } } },
    })
    const source = legs.find((leg) => leg.direction === "OUTFLOW")
    const destination = legs.find((leg) => leg.direction === "INFLOW")
    if (source && destination) {
      return {
        ...base,
        kind: "transfer",
        transfer: {
          sourceLegId: source.id,
          destinationLegId: destination.id,
          sourceWalletId: source.wallet.id,
          sourceWalletName: source.wallet.name,
          sourceCurrency: currencyRow(source.wallet.currency),
          destinationWalletId: destination.wallet.id,
          destinationWalletName: destination.wallet.name,
          destinationCurrency: currencyRow(destination.wallet.currency),
          sourceAmount: toMoneyString(source.amount),
          destinationAmount: toMoneyString(destination.amount),
        },
      }
    }
  }

  return {
    ...base,
    kind: transaction.type === "ADJUSTMENT" ? "adjustment" : "single",
    transfer: null,
  }
}

// ---------------------------------------------------------------------------
// Transaction feed + summaries
// ---------------------------------------------------------------------------

const TRANSACTION_SORT_KEYS = ["occurredAt", "amount", "createdAt"] as const
const TRANSACTION_TYPES = [
  "all",
  "INCOME",
  "EXPENSE",
  "TRANSFER",
  "ADJUSTMENT",
] as const
const TAG_MODES = ["or", "and"] as const
const TRANSACTION_PAGE_SIZES = [10, 20, 50, 100] as const

export type FinanceTransactionsQuery = {
  query: string
  wallet: string
  type: string
  category: string
  tags: string[]
  tagMode: string
  from: string
  to: string
  sort: string
  dir: SortDirection
  page: number
  pageSize: number
}

export function parseFinanceTransactionsQuery(
  params: RawSearchParams | URLSearchParams
): FinanceTransactionsQuery {
  return {
    query: readString(params, "query", "", 120),
    wallet: readString(params, "wallet", "all", 120) || "all",
    type: readEnum(params, "type", TRANSACTION_TYPES, "all"),
    category: readString(params, "category", "all", 120) || "all",
    tags: readMultiParam(params, "tag"),
    tagMode: readEnum(params, "tagMode", TAG_MODES, "or"),
    from: readString(params, "from", "", 10),
    to: readString(params, "to", "", 10),
    sort: readEnum(params, "sort", TRANSACTION_SORT_KEYS, "occurredAt"),
    dir: readSortDirection(params, "dir", "desc"),
    page: readPositiveInteger(params, "page", 1),
    pageSize: readPageSize(params, "pageSize", 10, TRANSACTION_PAGE_SIZES),
  }
}

async function transactionWhere(
  companyId: string,
  query: FinanceTransactionsQuery
): Promise<Prisma.FinanceTransactionWhereInput> {
  const where: Prisma.FinanceTransactionWhereInput = { companyId }

  if (query.wallet !== "all") where.walletId = query.wallet
  if (query.type !== "all")
    where.type = query.type as Prisma.EnumFinanceTransactionTypeFilter

  if (query.category !== "all") {
    const children = await prisma.financeCategory.findMany({
      where: { parentId: query.category },
      select: { id: true },
    })
    where.categoryId = {
      in: [query.category, ...children.map((child) => child.id)],
    }
  }

  if (query.tags.length) {
    if (query.tagMode === "and") {
      where.AND = query.tags.map((tagId) => ({
        tags: { some: { tagId } },
      }))
    } else {
      where.tags = { some: { tagId: { in: query.tags } } }
    }
  }

  const from = query.from ? parseDateKeyStart(query.from) : null
  const to = query.to ? parseDateKeyEndExclusive(query.to) : null
  if (from || to) {
    where.occurredAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lt: to } : {}),
    }
  }

  const search = query.query.trim()
  if (search) {
    where.note = { contains: search, mode: "insensitive" }
  }

  return where
}

type SummaryAccumulator = {
  currency: FinanceCurrencyRow
  income: Prisma.Decimal
  expense: Prisma.Decimal
  adjustmentIn: Prisma.Decimal
  adjustmentOut: Prisma.Decimal
  transferIn: Prisma.Decimal
  transferOut: Prisma.Decimal
}

function emptyAccumulator(currency: FinanceCurrencyRow): SummaryAccumulator {
  const zero = () => new Prisma.Decimal(0)
  return {
    currency,
    income: zero(),
    expense: zero(),
    adjustmentIn: zero(),
    adjustmentOut: zero(),
    transferIn: zero(),
    transferOut: zero(),
  }
}

/**
 * Per-currency totals over a filtered transaction set. Transfers never count
 * as income/expense; adjustments are reported separately (see the `adjust`
 * toggle on the feed page, which folds them into net when on).
 */
export async function aggregateFinanceSummary(
  where: Prisma.FinanceTransactionWhereInput,
  fillCurrencies: FinanceCurrencyRow[] = []
): Promise<FinanceCurrencySummary[]> {
  const rows = await prisma.financeTransaction.findMany({
    where,
    select: {
      type: true,
      direction: true,
      amount: true,
      wallet: { select: { currency: true } },
    },
  })

  const byCurrency = new Map<string, SummaryAccumulator>()
  for (const currency of fillCurrencies) {
    byCurrency.set(currency.id, emptyAccumulator(currency))
  }

  for (const row of rows) {
    const currency = currencyRow(row.wallet.currency)
    let acc = byCurrency.get(currency.id)
    if (!acc) {
      acc = emptyAccumulator(currency)
      byCurrency.set(currency.id, acc)
    }
    const amount = row.amount
    if (row.type === "INCOME") acc.income = acc.income.plus(amount)
    else if (row.type === "EXPENSE") acc.expense = acc.expense.plus(amount)
    else if (row.type === "ADJUSTMENT") {
      if (row.direction === "INFLOW")
        acc.adjustmentIn = acc.adjustmentIn.plus(amount)
      else acc.adjustmentOut = acc.adjustmentOut.plus(amount)
    } else if (row.direction === "INFLOW")
      acc.transferIn = acc.transferIn.plus(amount)
    else acc.transferOut = acc.transferOut.plus(amount)
  }

  return [...byCurrency.values()]
    .sort((a, b) => a.currency.code.localeCompare(b.currency.code))
    .map((acc) => ({
      currency: acc.currency,
      income: toMoneyString(acc.income),
      expense: toMoneyString(acc.expense),
      net: toMoneyString(acc.income.minus(acc.expense)),
      adjustmentIn: toMoneyString(acc.adjustmentIn),
      adjustmentOut: toMoneyString(acc.adjustmentOut),
      transferIn: toMoneyString(acc.transferIn),
      transferOut: toMoneyString(acc.transferOut),
    }))
}

/** Current-month per-currency summary across all of the company's wallets. */
export async function getFinanceMonthlySummary(scope: FinanceScope) {
  const { from, to } = getCurrentMonthRange()
  const wallets = await prisma.financeWallet.findMany({
    where: { companyId: scope.companyId, archivedAt: null },
    select: { currency: true },
  })
  const currencies = new Map<string, FinanceCurrencyRow>()
  for (const wallet of wallets) {
    const currency = currencyRow(wallet.currency)
    currencies.set(currency.id, currency)
  }
  return aggregateFinanceSummary(
    { companyId: scope.companyId, occurredAt: { gte: from, lt: to } },
    [...currencies.values()]
  )
}

export async function getFinanceTransactions(
  scope: FinanceScope,
  query: FinanceTransactionsQuery
): Promise<{
  result: PagedResult<FinanceTransactionRow>
  summary: FinanceCurrencySummary[]
}> {
  const where = await transactionWhere(scope.companyId, query)
  const total = await prisma.financeTransaction.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize

  const dir = query.dir
  const orderBy: Prisma.FinanceTransactionOrderByWithRelationInput[] =
    query.sort === "amount"
      ? [{ amount: dir }, { occurredAt: "desc" }, { id: "asc" }]
      : query.sort === "createdAt"
        ? [{ createdAt: dir }, { occurredAt: "desc" }, { id: "asc" }]
        : [{ occurredAt: dir }, { createdAt: "desc" }, { id: "asc" }]

  const [transactions, summary] = await Promise.all([
    prisma.financeTransaction.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      include: {
        wallet: { include: { currency: true } },
        category: { include: { parent: true } },
        tags: {
          include: { tag: true },
          orderBy: { tag: { slug: "asc" } },
        },
      },
    }),
    aggregateFinanceSummary(where),
  ])

  const rows: FinanceTransactionRow[] = transactions.map((transaction) => ({
    id: transaction.id,
    type: transaction.type,
    direction: transaction.direction,
    amount: toMoneyString(transaction.amount),
    walletId: transaction.wallet.id,
    walletName: transaction.wallet.name,
    currency: currencyRow(transaction.wallet.currency),
    categoryId: transaction.category.id,
    categoryName: formatCategoryName(transaction.category.name),
    categoryParentName: transaction.category.parent
      ? formatCategoryName(transaction.category.parent.name)
      : null,
    tags: transaction.tags.map((item) => ({
      id: item.tag.id,
      slug: item.tag.slug,
    })),
    note: transaction.note,
    occurredAt: transaction.occurredAt.toISOString(),
    createdAt: transaction.createdAt.toISOString(),
    transferGroupId: transaction.transferGroupId,
  }))

  return {
    result: {
      rows,
      total,
      page,
      pageSize: query.pageSize,
      pageCount,
      from: total === 0 ? 0 : skip + 1,
      to: total === 0 ? 0 : Math.min(skip + rows.length, total),
    },
    summary,
  }
}

// ---------------------------------------------------------------------------
// Admin reference data
// ---------------------------------------------------------------------------

const CURRENCY_STATUSES = ["all", "active", "inactive"] as const
const CURRENCY_SORT_KEYS = ["code", "name", "createdAt"] as const

export type CurrenciesQuery = {
  query: string
  status: string
  sort: string
  dir: SortDirection
  page: number
  pageSize: number
}

export function parseCurrenciesQuery(
  params: RawSearchParams | URLSearchParams
): CurrenciesQuery {
  return {
    query: readString(params, "query", "", 120),
    status: readEnum(params, "status", CURRENCY_STATUSES, "all"),
    sort: readEnum(params, "sort", CURRENCY_SORT_KEYS, "code"),
    dir: readSortDirection(params, "dir", "asc"),
    page: readPositiveInteger(params, "page", 1),
    pageSize: readPageSize(params, "pageSize", 10, TRANSACTION_PAGE_SIZES),
  }
}

export type FinanceCurrencyAdminRow = FinanceCurrencyRow & {
  name: string
  isActive: boolean
  isDefault: boolean
  walletCount: number
  updatedAt: string
}

export async function getCurrenciesAdmin(query: CurrenciesQuery) {
  const where: Prisma.FinanceCurrencyWhereInput = {}
  if (query.status === "active") where.isActive = true
  if (query.status === "inactive") where.isActive = false
  const search = query.query.trim()
  if (search) {
    where.OR = [
      { code: { contains: search, mode: "insensitive" } },
      { name: { contains: search, mode: "insensitive" } },
      { symbol: { contains: search, mode: "insensitive" } },
    ]
  }

  const total = await prisma.financeCurrency.count({ where })
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize))
  const page = Math.min(Math.max(query.page, 1), pageCount)
  const skip = (page - 1) * query.pageSize
  const dir = query.dir
  const orderBy: Prisma.FinanceCurrencyOrderByWithRelationInput[] =
    query.sort === "name"
      ? [{ name: dir }, { id: "asc" }]
      : query.sort === "createdAt"
        ? [{ createdAt: dir }, { id: "asc" }]
        : [{ code: dir }, { id: "asc" }]

  const currencies = await prisma.financeCurrency.findMany({
    where,
    orderBy,
    skip,
    take: query.pageSize,
    include: { _count: { select: { wallets: true } } },
  })

  const result: PagedResult<FinanceCurrencyAdminRow> = {
    rows: currencies.map((currency) => ({
      ...currencyRow(currency),
      name: currency.name,
      isActive: currency.isActive,
      isDefault: currency.isDefault,
      walletCount: currency._count.wallets,
      updatedAt: currency.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize: query.pageSize,
    pageCount,
    from: total === 0 ? 0 : skip + 1,
    to: total === 0 ? 0 : Math.min(skip + currencies.length, total),
  }
  return result
}

export async function getCurrencyForEdit(id: string) {
  const currency = await prisma.financeCurrency.findUnique({
    where: { id },
    include: { _count: { select: { wallets: true } } },
  })
  if (!currency) return null
  return {
    ...currencyRow(currency),
    name: currency.name,
    isActive: currency.isActive,
    isDefault: currency.isDefault,
    walletCount: currency._count.wallets,
  }
}

export type MasterCategoryRow = {
  id: string
  name: string
  displayName: string
  parentId: string | null
  parentDisplayName: string | null
  isSystem: boolean
  childCount: number
  transactionCount: number
  userCount: number
  updatedAt: string
}

export async function getMasterCategoriesAdmin(
  companyId: string,
  search: string
): Promise<MasterCategoryRow[]> {
  const term = search.trim()
  const categories = await prisma.financeCategory.findMany({
    where: {
      companyId,
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              {
                parent: {
                  name: { contains: term, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    },
    orderBy: [{ parentId: "asc" }, { name: "asc" }],
    include: {
      parent: true,
      _count: {
        select: {
          children: true,
          transactions: true,
          membershipCategories: true,
        },
      },
    },
    take: 500,
  })
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    displayName: formatCategoryName(category.name),
    parentId: category.parentId,
    parentDisplayName: category.parent
      ? formatCategoryName(category.parent.name)
      : null,
    isSystem: category.isSystem,
    childCount: category._count.children,
    transactionCount: category._count.transactions,
    userCount: category._count.membershipCategories,
    updatedAt: category.updatedAt.toISOString(),
  }))
}

export type MasterFinanceTagRow = {
  id: string
  slug: string
  isSystem: boolean
  transactionCount: number
  userCount: number
  updatedAt: string
}

export async function getMasterFinanceTagsAdmin(
  companyId: string,
  search: string
): Promise<MasterFinanceTagRow[]> {
  const term = search.trim()
  const tags = await prisma.financeTag.findMany({
    where: {
      companyId,
      ...(term ? { slug: { contains: term, mode: "insensitive" } } : {}),
    },
    orderBy: { slug: "asc" },
    include: {
      _count: {
        select: { transactions: true, membershipTags: true },
      },
    },
    take: 500,
  })
  return tags.map((tag) => ({
    id: tag.id,
    slug: tag.slug,
    isSystem: tag.isSystem,
    transactionCount: tag._count.transactions,
    userCount: tag._count.membershipTags,
    updatedAt: tag.updatedAt.toISOString(),
  }))
}

export async function getMasterCategoryForEdit(companyId: string, id: string) {
  const category = await prisma.financeCategory.findFirst({
    where: { id, companyId },
    include: { _count: { select: { children: true } } },
  })
  if (!category) return null
  return {
    id: category.id,
    name: category.name,
    displayName: formatCategoryName(category.name),
    parentId: category.parentId,
    isSystem: category.isSystem,
    childCount: category._count.children,
  }
}

export async function getMasterFinanceTagForEdit(
  companyId: string,
  id: string
) {
  const tag = await prisma.financeTag.findFirst({
    where: { id, companyId },
  })
  if (!tag) return null
  return { id: tag.id, slug: tag.slug, isSystem: tag.isSystem }
}

export async function getRootCategoryOptions(
  companyId: string,
  excludeId?: string | null
) {
  const roots = await prisma.financeCategory.findMany({
    where: {
      companyId,
      parentId: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    orderBy: { name: "asc" },
  })
  return roots.map((root) => ({
    id: root.id,
    label: formatCategoryName(root.name),
  }))
}
