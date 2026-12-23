import { revalidatePath } from "next/cache"

import { requireCommerceFeature } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { CommerceError } from "@/lib/commerce/errors"
import { validateWorkflowGraph } from "@/lib/commerce/workflow"
import {
  normalizeWorkflowTemplateInput,
  workflowTemplateInputSchema,
} from "@/lib/validations/commerce"
import type { ActionResult } from "@/lib/posts/mutations"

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
  return safeError()
}

function revalidateWorkflowTemplatePaths() {
  revalidatePath("/admin/workflows")
  revalidatePath("/admin/workflows/[id]/edit", "page")
}

export type WorkflowTemplateListItem = {
  id: string
  name: string
  description: string
  stepCount: number
  offeringCount: number
  updatedAt: Date
}

/** Company-scoped template list with step + attachment counts. */
export async function getWorkflowTemplates(): Promise<
  WorkflowTemplateListItem[]
> {
  const session = await requireCommerceFeature("offerings")
  const rows = await prisma.workflowTemplate.findMany({
    where: { companyId: session.companyId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      description: true,
      updatedAt: true,
      _count: { select: { steps: true, offerings: true } },
    },
  })
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    stepCount: row._count.steps,
    offeringCount: row._count.offerings,
    updatedAt: row.updatedAt,
  }))
}

export type WorkflowTemplateOption = {
  id: string
  name: string
  stepCount: number
}

/** Lightweight options for the offering form picker. */
export async function getWorkflowTemplateOptions(): Promise<
  WorkflowTemplateOption[]
> {
  const session = await requireCommerceFeature("offerings")
  const rows = await prisma.workflowTemplate.findMany({
    where: { companyId: session.companyId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      _count: { select: { steps: true } },
    },
  })
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    stepCount: row._count.steps,
  }))
}

export type WorkflowTemplateForEdit = {
  id: string
  name: string
  description: string
  steps: Array<{
    key: string
    name: string
    instructions: string
    actorType: "STAFF" | "ASSIGNEE" | "PROJECT_MANAGER" | "CLIENT"
    clientVisible: boolean
    isStart: boolean
    requiresPayment: boolean
    estimatedDurationMinutes: number | null
  }>
  transitions: Array<{
    fromKey: string
    toKey: string | null
    label: string
    kind: "COMPLETE" | "APPROVE" | "DECLINE" | "REVERT" | "CUSTOM"
    requiresNote: boolean
  }>
}

/** Full template graph for the editor (company-scoped). */
export async function getWorkflowTemplateForEdit(
  id: string
): Promise<WorkflowTemplateForEdit | null> {
  const session = await requireCommerceFeature("offerings")
  const template = await prisma.workflowTemplate.findFirst({
    where: { id, companyId: session.companyId },
    include: {
      steps: {
        orderBy: { sortOrder: "asc" },
        select: {
          key: true,
          name: true,
          instructions: true,
          actorType: true,
          clientVisible: true,
          isStart: true,
          isTerminal: true,
          requiresPayment: true,
          estimatedDurationMinutes: true,
        },
      },
      transitions: {
        orderBy: { sortOrder: "asc" },
        select: {
          label: true,
          kind: true,
          requiresNote: true,
          fromStep: { select: { key: true } },
          toStep: { select: { key: true } },
        },
      },
    },
  })
  if (!template) return null
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    steps: template.steps.map((step) => ({
      key: step.key,
      name: step.name,
      instructions: step.instructions,
      actorType: step.actorType,
      clientVisible: step.clientVisible,
      isStart: step.isStart,
      requiresPayment: step.requiresPayment,
      estimatedDurationMinutes: step.estimatedDurationMinutes,
    })),
    transitions: template.transitions.map((transition) => ({
      fromKey: transition.fromStep.key,
      toKey: transition.toStep?.key ?? null,
      label: transition.label,
      kind: transition.kind,
      requiresNote: transition.requiresNote,
    })),
  }
}

/**
 * Create or update a template. The graph is replaced wholesale (same model
 * as offering workflow definitions); drafts may be partial, and published
 * templates are validated with the shared graph rules.
 */
export async function saveWorkflowTemplate(
  input: unknown,
  templateId?: string
): Promise<ActionResult> {
  const session = await requireCommerceFeature("offerings")
  const companyId = session.companyId
  let parsed
  try {
    parsed = normalizeWorkflowTemplateInput(
      workflowTemplateInputSchema.parse(input)
    )
  } catch (error) {
    return validationError(error)
  }

  try {
    validateWorkflowGraph(parsed.workflowSteps, parsed.workflowTransitions, {
      requireWorkflow: false,
    })

    const saved = await prisma.$transaction(async (tx) => {
      let templateIdToUse = templateId
      if (templateId) {
        const existing = await tx.workflowTemplate.findFirst({
          where: { id: templateId, companyId },
          select: { id: true },
        })
        if (!existing) throw new CommerceError("Template not found.")
        await tx.workflowTemplateTransition.deleteMany({
          where: { templateId },
        })
        await tx.workflowTemplateStep.deleteMany({ where: { templateId } })
      }

      const template = templateIdToUse
        ? await tx.workflowTemplate.update({
            where: { id: templateIdToUse },
            data: {
              name: parsed.name,
              description: parsed.description,
            },
          })
        : await tx.workflowTemplate.create({
            data: {
              companyId,
              name: parsed.name,
              description: parsed.description,
            },
          })
      templateIdToUse = template.id

      const idByKey = new Map<string, string>()
      for (const [index, step] of parsed.workflowSteps.entries()) {
        const createdStep = await tx.workflowTemplateStep.create({
          data: {
            templateId: template.id,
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
      for (const [index, t] of parsed.workflowTransitions.entries()) {
        const fromId = idByKey.get(t.fromKey)
        if (!fromId) continue
        await tx.workflowTemplateTransition.create({
          data: {
            templateId: template.id,
            fromStepId: fromId,
            toStepId: t.toKey ? (idByKey.get(t.toKey) ?? null) : null,
            label: t.label,
            kind: t.kind,
            requiresNote: t.requiresNote,
            sortOrder: index,
          },
        })
      }

      return template
    })

    revalidateWorkflowTemplatePaths()
    return { ok: true, id: saved.id }
  } catch (error) {
    return validationError(error)
  }
}

/**
 * Delete a template. Blocked while any offering references it (the DB also
 * enforces this with a Restrict FK) — detach those offerings first.
 */
export async function deleteWorkflowTemplate(
  id: string
): Promise<ActionResult> {
  const session = await requireCommerceFeature("offerings")
  if (!id || typeof id !== "string") {
    return validationError(new CommerceError("Missing template id."))
  }

  try {
    const existing = await prisma.workflowTemplate.findFirst({
      where: { id, companyId: session.companyId },
      select: { id: true, _count: { select: { offerings: true } } },
    })
    if (!existing) {
      return validationError(new CommerceError("Template not found."))
    }
    if (existing._count.offerings > 0) {
      return validationError(
        new CommerceError(
          "This template is used by offerings. Switch those offerings to a custom workflow or another template first."
        )
      )
    }

    // Steps + transitions cascade.
    await prisma.workflowTemplate.delete({ where: { id: existing.id } })
    revalidateWorkflowTemplatePaths()
    return { ok: true, id: existing.id }
  } catch (error) {
    return validationError(error)
  }
}
