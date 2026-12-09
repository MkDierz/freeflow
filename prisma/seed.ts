import { auth } from "../lib/auth"
import { prisma } from "../lib/db"
import { ensureFinanceSetup } from "../lib/finance/ledger"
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

async function seedRolesAndFeatures() {
  const adminRole = await prisma.role.upsert({
    where: { key: "admin" },
    create: {
      key: "admin",
      name: "Admin",
      description:
        "Can read, write, delete, publish, and manage all posts + tags.",
    },
    update: { name: "Admin" },
  })

  const writerRole = await prisma.role.upsert({
    where: { key: "writter" },
    create: {
      key: "writter",
      name: "Writter",
      description:
        "Can read, write, delete, publish, and tag their own posts + shared tags.",
    },
    update: { name: "Writter" },
  })

  const sharedFeatureDefs = [
    { key: "posts", name: "Posts", description: "Blog post management" },
    { key: "tags", name: "Tags", description: "Shared tag management" },
    { key: "dashboard", name: "Dashboard", description: "Blog dashboard" },
  ]
  const adminFeatureDefs = [
    {
      key: "users",
      name: "User Management",
      description: "Enable/disable users",
    },
    {
      key: "roles",
      name: "Role Management",
      description: "Add/disable roles + map features",
    },
    {
      key: "features",
      name: "Feature Management",
      description: "View seeded application features",
    },
    {
      key: "finance-admin",
      name: "Finance Admin",
      description: "Manage finance currencies, categories and tags",
    },
  ]

  for (const featureDef of [...sharedFeatureDefs, ...adminFeatureDefs]) {
    const feature = await prisma.feature.upsert({
      where: { key: featureDef.key },
      create: featureDef,
      update: { name: featureDef.name, description: featureDef.description },
    })

    const roles = adminFeatureDefs.some((item) => item.key === featureDef.key)
      ? [adminRole]
      : [adminRole, writerRole]
    for (const role of roles) {
      await prisma.roleFeature.upsert({
        where: {
          roleId_featureId: { roleId: role.id, featureId: feature.id },
        },
        create: { roleId: role.id, featureId: feature.id },
        update: {},
      })
    }
  }

  return { adminRole, writerRole }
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

  const { adminRole } = await seedRolesAndFeatures()
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
    create: { userId: admin.id, roleId: adminRole.id },
    update: {},
  })

  return admin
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
    const rootCategory = await prisma.financeCategory.upsert({
      where: { nameKey: rootKey },
      create: {
        name: root.name,
        nameKey: rootKey,
        parentId: null,
        isSystem: true,
      },
      update: { isSystem: true },
    })
    for (const childName of root.children ?? []) {
      const childKey = categoryNameKey(rootCategory.id, childName)
      await prisma.financeCategory.upsert({
        where: { nameKey: childKey },
        create: {
          name: childName,
          nameKey: childKey,
          parentId: rootCategory.id,
          isSystem: true,
        },
        update: { isSystem: true },
      })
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
    await prisma.financeTag.upsert({
      where: { slug },
      create: { slug, isSystem: true },
      update: { isSystem: true },
    })
  }
}

async function seedSampleContent(adminId: string | null) {
  const tagDefs = [
    { name: "Next.js", slug: "nextjs" },
    { name: "SEO", slug: "seo" },
    { name: "CMS", slug: "cms" },
    { name: "Content", slug: "content" },
    { name: "Unused", slug: "unused" },
  ]

  for (const tag of tagDefs) {
    await prisma.tag.upsert({
      where: { slug: tag.slug },
      create: tag,
      update: { name: tag.name },
    })
  }

  const tag = await prisma.tag.findUniqueOrThrow({ where: { slug: "nextjs" } })
  const seo = await prisma.tag.findUniqueOrThrow({ where: { slug: "seo" } })
  const sampleSlug = "welcome-to-freeflow"
  const existing = await prisma.post.findUnique({ where: { slug: sampleSlug } })
  if (existing) return

  const now = new Date()
  await prisma.post.create({
    data: {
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
  const admin = await seedAdmin()
  await seedFinanceReferenceData()
  await ensureFinanceSetup(admin.id)
  await seedSampleContent(admin.id)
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
