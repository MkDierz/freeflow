import type { Prisma } from "@prisma/client"

import { CommerceError } from "@/lib/commerce/errors"
import { prisma } from "@/lib/db"
import type { OfferingInput } from "@/lib/validations/commerce"

type Tx = Prisma.TransactionClient

export type WorkflowGraphStep = OfferingInput["workflowSteps"][number]
export type WorkflowGraphTransition =
  OfferingInput["workflowTransitions"][number]

/**
 * Validate a workflow definition graph before it is persisted or published.
 * Rules: unique step keys, exactly one start, every non-terminal step has an
 * outgoing transition, every transition endpoint exists, and every step is
 * reachable from the start. Loops and backward edges are allowed.
 */
export function validateWorkflowGraph(
  steps: WorkflowGraphStep[],
  transitions: WorkflowGraphTransition[],
  opts: { requireWorkflow: boolean }
): void {
  if (!steps.length) {
    if (opts.requireWorkflow) {
      throw new CommerceError(
        "Add at least one workflow step before publishing.",
        "workflowSteps"
      )
    }
    return
  }

  const keys = new Set<string>()
  for (const step of steps) {
    if (keys.has(step.key)) {
      throw new CommerceError(
        `Duplicate workflow step: ${step.name}`,
        "workflowSteps"
      )
    }
    keys.add(step.key)
  }

  const starts = steps.filter((s) => s.isStart)
  if (starts.length !== 1) {
    throw new CommerceError(
      starts.length === 0
        ? "Mark exactly one step as the starting step."
        : "Only one step can be the starting step.",
      "workflowSteps"
    )
  }

  const outgoing = new Map<string, WorkflowGraphTransition[]>()
  for (const t of transitions) {
    if (!keys.has(t.fromKey)) {
      throw new CommerceError(
        `Transition "${t.label}" starts from an unknown step.`,
        "workflowTransitions"
      )
    }
    if (t.toKey && !keys.has(t.toKey)) {
      throw new CommerceError(
        `Transition "${t.label}" goes to an unknown step.`,
        "workflowTransitions"
      )
    }
    const list = outgoing.get(t.fromKey) ?? []
    list.push(t)
    outgoing.set(t.fromKey, list)
  }

  for (const step of steps) {
    if (!step.isTerminal && !outgoing.get(step.key)?.length) {
      throw new CommerceError(
        `Step "${step.name}" needs an outgoing transition (or mark it terminal).`,
        "workflowTransitions"
      )
    }
  }

  // Reachability from the start step (loops fine — visited set).
  const adjacency = new Map<string, string[]>()
  for (const t of transitions) {
    if (!t.toKey) continue
    const list = adjacency.get(t.fromKey) ?? []
    list.push(t.toKey)
    adjacency.set(t.fromKey, list)
  }
  const startKey = starts[0].key
  const seen = new Set<string>([startKey])
  const queue = [startKey]
  while (queue.length) {
    const current = queue.shift()!
    for (const next of adjacency.get(current) ?? []) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  for (const step of steps) {
    if (!seen.has(step.key)) {
      throw new CommerceError(
        `Step "${step.name}" is not reachable from the starting step.`,
        "workflowSteps"
      )
    }
  }
}

export type DefinitionStep = {
  id: string
  key: string
  name: string
  instructions: string
  actorType: string
  clientVisible: boolean
  isStart: boolean
  isTerminal: boolean
  requiresPayment: boolean
  estimatedDurationMinutes: number | null
  sortOrder: number
}

export type DefinitionTransition = {
  fromStepId: string
  toStepId: string | null
  label: string
  kind: string
  requiresNote: boolean
  sortOrder: number
}

export type ResolvedWorkflowGraph = {
  steps: DefinitionStep[]
  transitions: DefinitionTransition[]
  /**
   * True when the graph came from a linked template. Order snapshots then
   * leave `sourceStepId` null — that FK points at per-offering definition
   * rows only; the snapshot rows are the independent copy either way.
   */
  templateDerived: boolean
}

/**
 * Effective workflow graph for order creation: the live template when the
 * offering is linked to one, otherwise the offering's own definitions.
 * Template rows are mapped into the definition shape so snapshot code is
 * unchanged.
 */
export async function resolveOfferingWorkflowGraph(offering: {
  workflowTemplateId: string | null
  workflowSteps: DefinitionStep[]
  workflowTransitions: DefinitionTransition[]
}): Promise<ResolvedWorkflowGraph> {
  if (!offering.workflowTemplateId) {
    return {
      steps: offering.workflowSteps,
      transitions: offering.workflowTransitions,
      templateDerived: false,
    }
  }

  const template = await prisma.workflowTemplate.findFirst({
    where: { id: offering.workflowTemplateId },
    include: {
      steps: { orderBy: { sortOrder: "asc" } },
      transitions: { orderBy: { sortOrder: "asc" } },
    },
  })
  if (!template) {
    // The Restrict FK makes this unreachable in practice; fall back to the
    // offering's own (possibly empty) definitions.
    return {
      steps: offering.workflowSteps,
      transitions: offering.workflowTransitions,
      templateDerived: false,
    }
  }

  return {
    steps: template.steps.map((step) => ({
      id: step.id,
      key: step.key,
      name: step.name,
      instructions: step.instructions,
      actorType: step.actorType,
      clientVisible: step.clientVisible,
      isStart: step.isStart,
      isTerminal: step.isTerminal,
      requiresPayment: step.requiresPayment,
      estimatedDurationMinutes: step.estimatedDurationMinutes,
      sortOrder: step.sortOrder,
    })),
    transitions: template.transitions.map((transition) => ({
      fromStepId: transition.fromStepId,
      toStepId: transition.toStepId,
      label: transition.label,
      kind: transition.kind,
      requiresNote: transition.requiresNote,
      sortOrder: transition.sortOrder,
    })),
    templateDerived: true,
  }
}

/**
 * Clone an offering's current workflow definitions into order snapshot rows.
 * The order's graph is then fully independent of later definition edits.
 */
export async function instantiateOrderWorkflow(
  tx: Tx,
  orderId: string,
  steps: DefinitionStep[],
  transitions: DefinitionTransition[],
  templateDerived = false
) {
  const idByDefinitionId = new Map<string, string>()
  const created: Array<{ id: string; isStart: boolean }> = []

  for (const step of [...steps].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const row = await tx.orderWorkflowStep.create({
      data: {
        orderId,
        // Template-derived steps have no per-offering definition row to
        // reference (sourceStepId FK targets definition rows only).
        sourceStepId: templateDerived ? null : step.id,
        key: step.key,
        name: step.name,
        instructions: step.instructions,
        actorType: step.actorType as never,
        clientVisible: step.clientVisible,
        isStart: step.isStart,
        isTerminal: step.isTerminal,
        requiresPayment: step.requiresPayment,
        estimatedDurationMinutes: step.estimatedDurationMinutes,
        sortOrder: step.sortOrder,
        status: "PENDING",
      },
      select: { id: true, isStart: true },
    })
    idByDefinitionId.set(step.id, row.id)
    created.push(row)
  }

  for (const t of transitions) {
    const fromId = idByDefinitionId.get(t.fromStepId)
    if (!fromId) continue
    await tx.orderWorkflowTransition.create({
      data: {
        orderId,
        fromStepId: fromId,
        toStepId: t.toStepId
          ? (idByDefinitionId.get(t.toStepId) ?? null)
          : null,
        label: t.label,
        kind: t.kind as never,
        requiresNote: t.requiresNote,
        sortOrder: t.sortOrder,
      },
    })
  }

  return created
}

/** Activate the start step of a freshly created order. */
export async function activateStartStep(tx: Tx, orderId: string) {
  const start = await tx.orderWorkflowStep.findFirst({
    where: { orderId, isStart: true },
    select: { id: true },
  })
  if (!start) return null
  await tx.orderWorkflowStep.update({
    where: { id: start.id },
    data: {
      status: "ACTIVE",
      enteredAt: new Date(),
      visitCount: 1,
    },
  })
  return start.id
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000)
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60_000)
}
