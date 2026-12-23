import { revalidatePath } from "next/cache"

import { requireCommerceFeature, requireFeature } from "@/lib/auth/session"
import { slugify } from "@/lib/content"
import { prisma } from "@/lib/db"
import { FinanceError } from "@/lib/finance/errors"
import { assertPositive, assertScale, parseMoney } from "@/lib/finance/money"
import { CommerceError } from "@/lib/commerce/errors"
import { validateWorkflowGraph } from "@/lib/commerce/workflow"
import { deleteStoredObject } from "@/lib/storage"
import type { ActionResult } from "@/lib/posts/mutations"
import {
  commerceSettingsInputSchema,
  normalizeOfferingInput,
  offeringInputSchema,
} from "@/lib/validations/commerce"

function safeError(formError = "Something went wrong. Please try again.") {
  return { ok: false as const, formError }
}

function validationError(error: unknown): ActionResult {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (
      error as { issues: Array<{ path: (string | number)[]; message: string }> }
    ).issues
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of issues) {
      const key = String(issue.path[0] ?? "form")
      fieldErrors[key] ??= []
      fieldErrors[key].push(issue.message)
    }
    return { ok: false, formError: "Please check the form.", fieldErrors }
  }
  if (error instanceof CommerceError) {
    return {
      ok: false,
      formError: error.message,
      fieldErrors: error.field ? { [error.field]: [error.message] } : undefined,
    }
  }
  if (error instanceof FinanceError) {
    return {
      ok: false,
      formError: error.message,
      fieldErrors: error.field ? { [error.field]: [error.message] } : undefined,
    }
  }
  return safeError()
}

function revalidateOfferingPaths(companySlug?: string) {
  revalidatePath("/admin/offerings")
  revalidatePath("/admin/offerings/[id]/edit", "page")
  revalidatePath("/company/[slug]/shop", "page")
  revalidatePath("/company/[slug]/shop/[offeringSlug]", "page")
  revalidatePath("/sitemap.xml")
  if (companySlug) revalidatePath(`/company/${companySlug}/shop`)
}

/** Lazily create the company's commerce settings row (store starts DISABLED). */
export async function ensureCommerceSettings(companyId: string) {
  return prisma.companyCommerceSettings.upsert({
    where: { companyId },
    create: { companyId },
    update: {},
  })
}

async function uniqueOfferingSlug(
  companyId: string,
  base: string,
  excludeId?: string
) {
  const root = slugify(base) || `offering-${Date.now().toString(36)}`
  let candidate = root
  let suffix = 2
  for (;;) {
    const existing = await prisma.offering.findFirst({
      where: { companyId, slug: candidate },
      select: { id: true },
    })
    if (!existing || existing.id === excludeId) return candidate
    candidate = `${root}-${suffix}`
    suffix += 1
  }
}

export async function upsertOffering(
  input: unknown,
  offeringId?: string
): Promise<ActionResult> {
  const session = await requireCommerceFeature("offerings")
  const companyId = session.companyId
  let parsed
  try {
    parsed = normalizeOfferingInput(offeringInputSchema.parse(input))
  } catch (error) {
    return validationError(error)
  }

  try {
    const currency = await prisma.financeCurrency.findUnique({
      where: { id: parsed.currencyId },
    })
    if (!currency || !currency.isActive) {
      throw new CommerceError("Choose an active currency.", "currencyId")
    }
    const price = parseMoney(parsed.price)
    assertPositive(price, "Price")
    assertScale(price, currency.decimalPlaces, "Price")

    if (parsed.coverImage && !parsed.coverImageAlt) {
      throw new CommerceError(
        "Cover image alt text is required when a cover image is set.",
        "coverImageAlt"
      )
    }

    // Workflow graph: a linked template is the live graph (validated on
    // template save); custom graphs follow the draft/publish rules below.
    if (parsed.workflowTemplateId) {
      const template = await prisma.workflowTemplate.findFirst({
        where: { id: parsed.workflowTemplateId, companyId },
        select: { id: true },
      })
      if (!template) {
        throw new CommerceError(
          "Workflow template not found.",
          "workflowTemplateId"
        )
      }
    } else if (parsed.intent === "PUBLISHED") {
      validateWorkflowGraph(parsed.workflowSteps, parsed.workflowTransitions, {
        requireWorkflow: true,
      })
    } else if (parsed.workflowSteps.length) {
      const keys = new Set<string>()
      for (const step of parsed.workflowSteps) {
        if (keys.has(step.key)) {
          throw new CommerceError(
            `Duplicate workflow step: ${step.name}`,
            "workflowSteps"
          )
        }
        keys.add(step.key)
      }
      for (const t of parsed.workflowTransitions) {
        if (!keys.has(t.fromKey) || (t.toKey && !keys.has(t.toKey))) {
          throw new CommerceError(
            `Transition "${t.label}" references an unknown step.`,
            "workflowTransitions"
          )
        }
      }
    }

    // Bundle components: same company, never nested bundles or self.
    const componentIds = [
      ...new Set(
        parsed.type === "BUNDLE"
          ? parsed.componentIds.filter((id) => id && id !== offeringId)
          : []
      ),
    ]
    let components: Array<{ id: string; status: string }> = []
    if (componentIds.length) {
      components = await prisma.offering.findMany({
        where: { id: { in: componentIds }, companyId },
        select: { id: true, status: true },
      })
      const found = await prisma.offering.findMany({
        where: { id: { in: componentIds }, companyId },
        select: { id: true, type: true },
      })
      if (found.length !== componentIds.length) {
        throw new CommerceError(
          "One of the bundle components was not found in this company.",
          "componentIds"
        )
      }
      if (found.some((c) => c.type === "BUNDLE")) {
        throw new CommerceError(
          "Bundles cannot contain other bundles.",
          "componentIds"
        )
      }
      if (
        parsed.intent === "PUBLISHED" &&
        components.some((c) => c.status !== "PUBLISHED")
      ) {
        throw new CommerceError(
          "All bundle components must be published before the bundle can be published.",
          "componentIds"
        )
      }
    } else if (parsed.type === "BUNDLE" && parsed.intent === "PUBLISHED") {
      throw new CommerceError(
        "Add at least one component to publish a bundle.",
        "componentIds"
      )
    }

    const slug = await uniqueOfferingSlug(
      companyId,
      parsed.slug ?? parsed.title,
      offeringId
    )
    const status = parsed.intent

    let previousCover: string | null = null
    const saved = await prisma.$transaction(async (tx) => {
      const existing = offeringId
        ? await tx.offering.findFirst({
            where: { id: offeringId, companyId },
            select: { id: true, publishedAt: true, coverImage: true },
          })
        : null
      previousCover = existing?.coverImage ?? null
      if (offeringId && !existing) {
        throw new CommerceError("Offering not found.")
      }

      const publishedAt =
        status === "PUBLISHED"
          ? (existing?.publishedAt ?? new Date())
          : (existing?.publishedAt ?? null)

      const data = {
        type: parsed.type,
        status,
        title: parsed.title,
        slug,
        summary: parsed.summary,
        description: parsed.description,
        coverImage: parsed.coverImage,
        coverImageAlt: parsed.coverImageAlt,
        price,
        currencyId: currency.id,
        processingTimeDays: parsed.processingTimeDays,
        processingTimeLabel: parsed.processingTimeLabel,
        paymentTiming: parsed.paymentTiming,
        isFeatured: parsed.isFeatured,
        sortOrder: parsed.sortOrder,
        publishedAt,
        workflowTemplateId: parsed.workflowTemplateId,
        updatedByMembershipId: session.membershipId,
      }

      const offering = existing
        ? await tx.offering.update({ where: { id: existing.id }, data })
        : await tx.offering.create({
            data: {
              ...data,
              companyId,
              createdByMembershipId: session.membershipId,
            },
          })

      // Replace bundle components.
      await tx.offeringComponent.deleteMany({
        where: { bundleOfferingId: offering.id },
      })
      if (componentIds.length) {
        await tx.offeringComponent.createMany({
          data: componentIds.map((componentOfferingId, index) => ({
            bundleOfferingId: offering.id,
            componentOfferingId,
            quantity: 1,
            sortOrder: index,
          })),
        })
      }

      // Replace workflow definitions (orders keep their own snapshots).
      // A linked template clears any custom definitions — the template is
      // the live graph and orders snapshot it at creation.
      await tx.workflowTransitionDefinition.deleteMany({
        where: { offeringId: offering.id },
      })
      await tx.workflowStepDefinition.deleteMany({
        where: { offeringId: offering.id },
      })
      const workflowStepsToWrite = parsed.workflowTemplateId
        ? []
        : parsed.workflowSteps
      const workflowTransitionsToWrite = parsed.workflowTemplateId
        ? []
        : parsed.workflowTransitions
      const idByKey = new Map<string, string>()
      for (const [index, step] of workflowStepsToWrite.entries()) {
        const createdStep = await tx.workflowStepDefinition.create({
          data: {
            offeringId: offering.id,
            key: step.key,
            name: step.name,
            instructions: step.instructions ?? "",
            actorType: step.actorType,
            clientVisible: step.clientVisible,
            isStart: step.isStart,
            isTerminal: step.isTerminal,
            requiresPayment: step.requiresPayment,
            estimatedDurationMinutes: step.estimatedDurationMinutes ?? null,
            sortOrder: index,
          },
          select: { id: true },
        })
        idByKey.set(step.key, createdStep.id)
      }
      for (const [index, t] of workflowTransitionsToWrite.entries()) {
        const fromId = idByKey.get(t.fromKey)
        if (!fromId) continue
        await tx.workflowTransitionDefinition.create({
          data: {
            offeringId: offering.id,
            fromStepId: fromId,
            toStepId: t.toKey ? (idByKey.get(t.toKey) ?? null) : null,
            label: t.label,
            kind: t.kind,
            requiresNote: t.requiresNote,
            sortOrder: index,
          },
        })
      }

      return offering
    })

    // A replaced/removed uploaded cover: drop the old object after the DB
    // commit (storage failures only log, never break the offering).
    if (previousCover && previousCover !== parsed.coverImage) {
      await deleteStoredObject(previousCover)
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { slug: true },
    })
    revalidateOfferingPaths(company?.slug)
    return { ok: true, id: saved.id, slug: saved.slug }
  } catch (error) {
    return validationError(error)
  }
}

/**
 * Delete an offering. Offerings referenced by orders or bundles are blocked
 * (DB foreign keys also Restrict these) — archive those instead. The stored
 * cover image is removed after the DB delete so uploads are never orphaned.
 */
export async function deleteOffering(id: string): Promise<ActionResult> {
  const session = await requireCommerceFeature("offerings")
  if (!id || typeof id !== "string") {
    return validationError(new CommerceError("Missing offering id."))
  }

  try {
    const existing = await prisma.offering.findFirst({
      where: { id, companyId: session.companyId },
      select: {
        id: true,
        coverImage: true,
        _count: { select: { orders: true, bundledIn: true } },
      },
    })
    if (!existing) {
      return validationError(new CommerceError("Offering not found."))
    }
    if (existing._count.orders > 0) {
      return validationError(
        new CommerceError(
          "Offerings with orders can only be archived — order history must be preserved."
        )
      )
    }
    if (existing._count.bundledIn > 0) {
      return validationError(
        new CommerceError(
          "This offering is a component of a bundle. Remove it from the bundle first."
        )
      )
    }

    await prisma.offering.delete({ where: { id: existing.id } })
    await deleteStoredObject(existing.coverImage ?? "")

    const company = await prisma.company.findUnique({
      where: { id: session.companyId },
      select: { slug: true },
    })
    revalidateOfferingPaths(company?.slug)
    return { ok: true, id: existing.id }
  } catch (error) {
    return validationError(error)
  }
}

export async function setOfferingStatus(
  id: string,
  status: "PUBLISHED" | "DRAFT" | "ARCHIVED"
): Promise<ActionResult> {
  const session = await requireCommerceFeature("offerings")
  if (!id || typeof id !== "string") return safeError("Missing offering id.")
  try {
    const offering = await prisma.offering.findFirst({
      where: { id, companyId: session.companyId },
      include: {
        workflowSteps: { select: { id: true } },
        bundleComponents: {
          include: { component: { select: { status: true } } },
        },
      },
    })
    if (!offering) return safeError("Offering not found.")

    if (status === "PUBLISHED") {
      if (!offering.workflowSteps.length) {
        return safeError("Add a workflow before publishing this offering.")
      }
      if (
        offering.type === "BUNDLE" &&
        offering.bundleComponents.some(
          (c) => c.component.status !== "PUBLISHED"
        )
      ) {
        return safeError("All bundle components must be published first.")
      }
    }

    await prisma.offering.update({
      where: { id },
      data: {
        status,
        publishedAt:
          status === "PUBLISHED"
            ? (offering.publishedAt ?? new Date())
            : offering.publishedAt,
        updatedByMembershipId: session.membershipId,
      },
    })
    const company = await prisma.company.findUnique({
      where: { id: session.companyId },
      select: { slug: true },
    })
    revalidateOfferingPaths(company?.slug)
    return { ok: true, id }
  } catch (error) {
    return validationError(error)
  }
}

export async function updateCommerceSettings(
  input: unknown
): Promise<ActionResult> {
  const session = await requireFeature("company-settings")
  let parsed
  try {
    parsed = commerceSettingsInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    if (parsed.defaultSalesWalletId) {
      const wallet = await prisma.financeWallet.findFirst({
        where: {
          id: parsed.defaultSalesWalletId,
          companyId: session.companyId,
        },
        select: { id: true },
      })
      if (!wallet) {
        throw new CommerceError(
          "Default sales wallet must belong to this company.",
          "defaultSalesWalletId"
        )
      }
    }
    if (parsed.defaultSalesCategoryId) {
      const category = await prisma.financeCategory.findFirst({
        where: {
          id: parsed.defaultSalesCategoryId,
          OR: [{ companyId: session.companyId }, { companyId: null }],
        },
        select: { id: true },
      })
      if (!category) {
        throw new CommerceError(
          "Default sales category was not found.",
          "defaultSalesCategoryId"
        )
      }
    }

    await prisma.companyCommerceSettings.upsert({
      where: { companyId: session.companyId },
      create: { companyId: session.companyId, ...parsed },
      update: parsed,
    })
    revalidatePath("/admin/company")
    revalidatePath("/company/[slug]/shop", "page")
    revalidatePath("/company/[slug]/shop/[offeringSlug]", "page")
    revalidatePath("/sitemap.xml")
    revalidatePath("/", "layout")
    return { ok: true, id: session.companyId }
  } catch (error) {
    return validationError(error)
  }
}
