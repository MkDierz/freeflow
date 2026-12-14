import type { Prisma } from "@prisma/client"

/**
 * Company provisioning: every company gets the same template roles
 * (cloned per company so feature mappings can diverge later): company
 * admin (all tenant features), writter (posts/tags), finance (finance +
 * manual payment verification), project manager (offerings/orders/tasks),
 * worker (tasks), and pm-worker (manager + worker combined; memberships
 * hold exactly one role, so the combined persona is its own template).
 * Role keys stay stable — `admin` means "company admin" within a membership.
 */

export const ROLE_TEMPLATES = [
  {
    key: "admin",
    name: "Admin",
    description:
      "Company admin: manages members, roles, settings, posts, tags, finance, offerings, orders, and tasks for this company.",
    features: [
      "dashboard",
      "posts",
      "tags",
      "finance",
      "finance-admin",
      "users",
      "roles",
      "company-settings",
      "offerings",
      "orders",
      "tasks",
      "payments",
    ],
  },
  {
    key: "writter",
    name: "Writter",
    description:
      "Can create, edit, publish, and delete this company's posts and tags.",
    features: ["dashboard", "posts", "tags"],
  },
  {
    key: "finance",
    name: "Finance",
    description:
      "Can access this company's finance wallets, transactions, and categories, and verify manual client payments.",
    features: ["dashboard", "finance", "payments"],
  },
  {
    key: "pm",
    name: "Project Manager",
    description:
      "Manages this company's offerings, orders, workflow, and tasks; cannot verify payments or access finance.",
    features: ["dashboard", "offerings", "orders", "tasks"],
  },
  {
    key: "worker",
    name: "Worker",
    description:
      "Works on tasks assigned to them across this company's orders.",
    features: ["dashboard", "tasks"],
  },
  {
    key: "pm-worker",
    name: "PM / Worker",
    description:
      "Combined project manager and worker: manages offerings/orders/tasks and completes assigned work.",
    features: ["dashboard", "offerings", "orders", "tasks"],
  },
] as const

type Tx = Prisma.TransactionClient

/** Idempotently create the template roles (and feature mappings) for a company. */
export async function provisionCompanyRoles(tx: Tx, companyId: string) {
  const roles: Record<string, { id: string; key: string }> = {}
  for (const template of ROLE_TEMPLATES) {
    let role = await tx.role.findUnique({
      where: { companyId_key: { companyId, key: template.key } },
      select: { id: true, key: true },
    })
    if (!role) {
      role = await tx.role.create({
        data: {
          companyId,
          key: template.key,
          name: template.name,
          description: template.description,
        },
        select: { id: true, key: true },
      })
    }
    roles[template.key] = role

    const features = await tx.feature.findMany({
      where: { key: { in: [...template.features] } },
      select: { id: true, key: true },
    })
    if (features.length) {
      await tx.roleFeature.createMany({
        data: features.map((feature) => ({
          roleId: role.id,
          featureId: feature.id,
        })),
        skipDuplicates: true,
      })
    }
  }
  return roles
}

export async function getCompanyRoleByKey(
  tx: Tx,
  companyId: string,
  key: string
) {
  return tx.role.findUnique({
    where: { companyId_key: { companyId, key } },
    select: { id: true, key: true, disabled: true },
  })
}
