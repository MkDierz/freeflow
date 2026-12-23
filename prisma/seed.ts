import { auth } from "../lib/auth/server"
import { provisionCompanyRoles } from "../lib/companies/companies"
import { prisma } from "../lib/db"
import { ensureFinanceSetup, type FinanceScope } from "../lib/finance/ledger"
import { categoryNameKey } from "../lib/finance/normalize"

function getRequiredAdminEmail(): string {
  const email = process.env.SEED_ADMIN_EMAIL?.trim()
  if (!email) {
    throw new Error("SEED_ADMIN_EMAIL is required to seed the admin user")
  }
  return email
}

const adminEmail = getRequiredAdminEmail()
const adminName = process.env.SEED_ADMIN_NAME ?? "Admin"

const FEATURE_DEFS = [
  {
    key: "dashboard",
    name: "Dashboard",
    description: "Company dashboard + stats",
  },
  { key: "posts", name: "Posts", description: "Blog post management" },
  { key: "tags", name: "Tags", description: "Company tag management" },
  { key: "finance", name: "Finance", description: "Company finance workspace" },
  {
    key: "finance-admin",
    name: "Finance Admin",
    description: "Manage this company's finance categories and tags",
  },
  {
    key: "users",
    name: "Members",
    description: "Manage company members + roles",
  },
  { key: "roles", name: "Roles", description: "Company role management" },
  {
    key: "company-settings",
    name: "Company Settings",
    description: "Company profile + blog visibility/branding",
  },
  {
    key: "offerings",
    name: "Offerings",
    description: "Products, services, bundles + workflow templates",
  },
  {
    key: "orders",
    name: "Orders",
    description: "Company orders, clients, and manual sales",
  },
  {
    key: "tasks",
    name: "Tasks",
    description: "Order workflow tasks and subtasks",
  },
  {
    key: "payments",
    name: "Payments",
    description: "Verify manual client payments into finance",
  },
  {
    key: "features",
    name: "Feature Management",
    description: "Platform: view seeded application features",
  },
  {
    key: "companies",
    name: "Companies",
    description: "Platform: manage companies on this deployment",
  },
]

async function seedFeatures() {
  for (const def of FEATURE_DEFS) {
    await prisma.feature.upsert({
      where: { key: def.key },
      create: def,
      update: { name: def.name, description: def.description },
    })
  }
}

async function getOrCreateDefaultCompany() {
  const existing = await prisma.company.findFirst({
    where: { slug: "freeflow" },
  })
  if (existing) return existing
  return prisma.company.create({
    data: {
      name: "Freeflow",
      slug: "freeflow",
      blogDisplayName: "Freeflow",
      blogVisibility: "PUBLIC",
    },
  })
}

async function seedAdmin() {
  let admin = await prisma.user.findUnique({ where: { email: adminEmail } })

  if (!admin) {
    const adminPassword = process.env.SEED_ADMIN_PASSWORD
    if (!adminPassword) {
      throw new Error(
        "SEED_ADMIN_PASSWORD is required when creating the seed admin user"
      )
    }

    await auth.api.signUpEmail({
      body: { name: adminName, email: adminEmail, password: adminPassword },
    })
    admin = await prisma.user.findUniqueOrThrow({
      where: { email: adminEmail },
    })
  }

  await seedFeatures()
  const company = await getOrCreateDefaultCompany()

  const membership = await prisma.$transaction(async (tx) => {
    const roles = await provisionCompanyRoles(tx, company.id)
    await tx.user.update({
      where: { id: admin.id },
      data: { isPlatformAdmin: true },
    })
    const existingMembership = await tx.companyMembership.findFirst({
      where: { userId: admin.id, companyId: company.id },
      select: { id: true },
    })
    if (existingMembership) return existingMembership
    return tx.companyMembership.create({
      data: {
        userId: admin.id,
        companyId: company.id,
        roleId: roles.admin.id,
      },
      select: { id: true },
    })
  })

  return { admin, company, membership }
}

async function seedFinanceReferenceData() {
  const currencyDefs = [
    {
      code: "IDR",
      name: "Indonesian Rupiah",
      symbol: "Rp",
      decimalPlaces: 0,
      isDefault: true,
    },
    {
      code: "USD",
      name: "US Dollar",
      symbol: "$",
      decimalPlaces: 2,
      isDefault: false,
    },
    {
      code: "EUR",
      name: "Euro",
      symbol: "€",
      decimalPlaces: 2,
      isDefault: false,
    },
  ]

  for (const def of currencyDefs) {
    const existing = await prisma.financeCurrency.findUnique({
      where: { code: def.code },
    })
    if (!existing) {
      await prisma.financeCurrency.create({
        data: { ...def, isActive: true },
      })
    } else {
      // Preserve admin-chosen activation/default on re-seed.
      await prisma.financeCurrency.update({
        where: { id: existing.id },
        data: {
          name: def.name,
          symbol: def.symbol,
          decimalPlaces: def.decimalPlaces,
        },
      })
    }
  }
  const defaultCount = await prisma.financeCurrency.count({
    where: { isDefault: true },
  })
  if (defaultCount === 0) {
    await prisma.financeCurrency.update({
      where: { code: "IDR" },
      data: { isDefault: true, isActive: true },
    })
  }

  // System categories/tags are platform templates (companyId = null) linked
  // into each company membership at finance setup time.
  const categoryTree: Array<{ name: string; children?: string[] }> = [
    { name: "adjustment" },
    { name: "transfer" },
    {
      name: "client work",
      children: ["retainer", "project milestone", "consulting"],
    },
    {
      name: "operations",
      children: ["software", "hardware", "hosting", "office"],
    },
    {
      name: "taxes & fees",
      children: ["income tax", "platform fee", "bank fee"],
    },
    {
      name: "personal",
      children: ["food & dining", "travel", "utilities"],
    },
  ]

  for (const root of categoryTree) {
    const rootKey = categoryNameKey(null, root.name)
    let rootCategory = await prisma.financeCategory.findFirst({
      where: { companyId: null, nameKey: rootKey },
      include: { children: true },
    })
    if (!rootCategory) {
      rootCategory = await prisma.financeCategory.create({
        data: {
          companyId: null,
          name: root.name,
          nameKey: rootKey,
          parentId: null,
          isSystem: true,
        },
        include: { children: true },
      })
    }
    for (const childName of root.children ?? []) {
      const childKey = categoryNameKey(rootCategory.id, childName)
      const existingChild = rootCategory.children.find(
        (child) => child.nameKey === childKey
      )
      if (!existingChild) {
        await prisma.financeCategory.create({
          data: {
            companyId: null,
            name: childName,
            nameKey: childKey,
            parentId: rootCategory.id,
            isSystem: true,
          },
        })
      }
    }
  }

  const tagSlugs = [
    "tax-deductible",
    "reimbursable",
    "recurring",
    "urgent",
    "invoice-paid",
  ]
  for (const slug of tagSlugs) {
    const existing = await prisma.financeTag.findFirst({
      where: { companyId: null, slug },
      select: { id: true },
    })
    if (!existing) {
      await prisma.financeTag.create({
        data: { companyId: null, slug, isSystem: true },
      })
    }
  }
}

async function seedSampleContent(adminId: string, companyId: string) {
  const tagDefs = [
    { name: "Next.js", slug: "nextjs" },
    { name: "SEO", slug: "seo" },
    { name: "CMS", slug: "cms" },
    { name: "Content", slug: "content" },
    { name: "Unused", slug: "unused" },
  ]

  for (const def of tagDefs) {
    const existing = await prisma.tag.findFirst({
      where: { companyId, slug: def.slug },
      select: { id: true },
    })
    if (!existing) {
      await prisma.tag.create({ data: { companyId, ...def } })
    }
  }

  const tag = await prisma.tag.findFirstOrThrow({
    where: { companyId, slug: "nextjs" },
  })
  const seo = await prisma.tag.findFirstOrThrow({
    where: { companyId, slug: "seo" },
  })
  const sampleSlug = "welcome-to-freeflow"
  const existing = await prisma.post.findFirst({
    where: { companyId, slug: sampleSlug },
  })
  if (existing) return

  const now = new Date()
  await prisma.post.create({
    data: {
      companyId,
      title: "Welcome to Freeflow",
      slug: sampleSlug,
      content:
        "<h2>Getting started</h2><p>Create, edit, publish, tag, and track blog posts.</p>",
      excerpt: "A short introduction to Freeflow blog management.",
      published: true,
      noIndex: false,
      authorId: adminId,
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
      tags: { create: [{ tagId: tag.id }, { tagId: seo.id }] },
      stat: { create: { views: 0 } },
    },
  })
}

async function main() {
  const { admin, company, membership } = await seedAdmin()
  await seedFinanceReferenceData()
  const scope: FinanceScope = {
    companyId: company.id,
    membershipId: membership.id,
    userId: admin.id,
  }
  await ensureFinanceSetup(scope)
  await seedSampleContent(admin.id, company.id)
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (error) => {
    console.error(error)
    await prisma.$disconnect()
    process.exit(1)
  })
