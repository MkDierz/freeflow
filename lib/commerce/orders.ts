import { revalidatePath } from "next/cache"
import type { Prisma } from "@prisma/client"

import {
  requireCommerceFeature,
  requireSession,
  type AuthedTenant,
} from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { CommerceError } from "@/lib/commerce/errors"
import { resolveCompanyStore } from "@/lib/commerce/queries"
import {
  activateStartStep,
  addDays,
  instantiateOrderWorkflow,
  resolveOfferingWorkflowGraph,
} from "@/lib/commerce/workflow"
import { FinanceError } from "@/lib/finance/errors"
import {
  createSingleTransaction,
  ensureFinanceSetup,
  type FinanceScope,
} from "@/lib/finance/ledger"
import {
  assertPositive,
  assertScale,
  parseMoney,
  type Money,
} from "@/lib/finance/money"
import { parseDateKeyStart, parseDateTimeLocal } from "@/lib/finance/time"
import type { ActionResult } from "@/lib/posts/mutations"
import {
  assignOrderInputSchema,
  cancelOrderInputSchema,
  clientOrderInputSchema,
  manualSaleInputSchema,
  paymentClaimInputSchema,
  paymentVerifyInputSchema,
  stepTransitionInputSchema,
  taskInputSchema,
  taskStatusInputSchema,
} from "@/lib/validations/commerce"

type Tx = Prisma.TransactionClient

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
  if (error instanceof CommerceError || error instanceof FinanceError) {
    return {
      ok: false,
      formError: error.message,
      fieldErrors: error.field ? { [error.field]: [error.message] } : undefined,
    }
  }
  return safeError()
}

function scopeOf(session: AuthedTenant): FinanceScope {
  return {
    companyId: session.companyId,
    membershipId: session.membershipId,
    userId: session.user.id,
  }
}

function revalidateOrderPaths(orderId?: string, paid = false) {
  revalidatePath("/admin/orders")
  revalidatePath("/admin/tasks")
  revalidatePath("/admin/clients")
  revalidatePath("/dashboard")
  revalidatePath("/account/orders")
  if (orderId) {
    revalidatePath("/admin/orders/[id]", "page")
    revalidatePath("/account/orders/[id]", "page")
  }
  if (paid) {
    revalidatePath("/finance")
    revalidatePath("/finance/transactions")
  }
}

async function findOrCreateClient(
  tx: Tx,
  companyId: string,
  input: {
    userId?: string | null
    displayName: string
    email?: string | null
    phone?: string | null
  }
) {
  if (input.userId) {
    const existing = await tx.companyClient.findFirst({
      where: { companyId, userId: input.userId },
    })
    if (existing) {
      return tx.companyClient.update({
        where: { id: existing.id },
        data: {
          email: existing.email ?? input.email ?? null,
          phone: input.phone ?? existing.phone,
        },
      })
    }
  }
  return tx.companyClient.create({
    data: {
      companyId,
      userId: input.userId ?? null,
      displayName: input.displayName,
      email: input.email ?? null,
      phone: input.phone ?? null,
    },
  })
}

type OfferingWithWorkflow = Prisma.OfferingGetPayload<{
  include: {
    workflowSteps: true
    workflowTransitions: true
    bundleComponents: { include: { component: { select: { title: true } } } }
  }
}>

/** Create the order row + bundle lines + workflow snapshot in one tx. */
async function createOrderCore(
  tx: Tx,
  params: {
    offering: OfferingWithWorkflow
    companyId: string
    clientId: string
    buyerUserId: string | null
    source: "CLIENT_BOOKING" | "STAFF_MANUAL_SALE"
    quantity: number
    totalAmount: Money
    requirementsNote?: string | null
    requestedDate?: Date | null
    createdByMembershipId?: string | null
    projectManagerMembershipId?: string | null
    clientName: string
    clientEmail?: string | null
    clientPhone?: string | null
  }
) {
  const { offering } = params
  const order = await tx.order.create({
    data: {
      companyId: params.companyId,
      clientId: params.clientId,
      buyerUserId: params.buyerUserId,
      offeringId: offering.id,
      source: params.source,
      offeringTitle: offering.title,
      offeringType: offering.type,
      unitPrice: offering.price,
      quantity: params.quantity,
      totalAmount: params.totalAmount,
      currencyId: offering.currencyId,
      paymentTiming: offering.paymentTiming,
      clientNameSnapshot: params.clientName,
      clientEmailSnapshot: params.clientEmail ?? null,
      clientPhoneSnapshot: params.clientPhone ?? null,
      requirementsNote: params.requirementsNote ?? null,
      requestedDate: params.requestedDate ?? null,
      createdByMembershipId: params.createdByMembershipId ?? null,
      projectManagerMembershipId: params.projectManagerMembershipId ?? null,
      estimatedCompletionAt:
        offering.processingTimeDays > 0
          ? addDays(new Date(), offering.processingTimeDays)
          : null,
    },
    select: { id: true },
  })

  if (offering.bundleComponents.length) {
    await tx.orderBundleLine.createMany({
      data: offering.bundleComponents.map((c) => ({
        orderId: order.id,
        componentOfferingId: c.componentOfferingId,
        nameSnapshot: c.component.title,
        quantity: c.quantity,
        sortOrder: c.sortOrder,
      })),
    })
  }

  // Live template link wins over the offering's own definitions; orders
  // always snapshot the graph at creation.
  const graph = await resolveOfferingWorkflowGraph(offering)
  await instantiateOrderWorkflow(
    tx,
    order.id,
    graph.steps,
    graph.transitions,
    graph.templateDerived
  )
  return order.id
}

/**
 * Start fulfillment when allowed: immediately for BEFORE_COMPLETION orders,
 * or once PAID for BEFORE_FULFILLMENT orders. No-op when already started.
 */
async function activateIfEligible(tx: Tx, orderId: string) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      paymentStatus: true,
      paymentTiming: true,
      offering: { select: { processingTimeDays: true } },
    },
  })
  if (!order || order.status === "COMPLETED" || order.status === "CANCELLED") {
    return
  }
  const eligible =
    order.paymentTiming === "BEFORE_COMPLETION" ||
    order.paymentStatus === "PAID"
  if (!eligible) return

  const activeStep = await tx.orderWorkflowStep.findFirst({
    where: { orderId, status: "ACTIVE" },
    select: { id: true },
  })
  if (activeStep) return

  const startedId = await activateStartStep(tx, orderId)
  await tx.order.update({
    where: { id: orderId },
    data: {
      status: startedId ? "IN_PROGRESS" : "COMPLETED",
      actualCompletedAt: startedId ? null : new Date(),
      ...(order.paymentStatus === "PAID" &&
      order.offering.processingTimeDays > 0
        ? {
            estimatedCompletionAt: addDays(
              new Date(),
              order.offering.processingTimeDays
            ),
          }
        : {}),
    },
  })
}

async function loadPublishedOffering(
  tx: Tx,
  offeringId: string,
  companyId: string
) {
  const offering = await tx.offering.findFirst({
    where: { id: offeringId, companyId, status: "PUBLISHED" },
    include: {
      workflowSteps: { orderBy: { sortOrder: "asc" } },
      workflowTransitions: { orderBy: { sortOrder: "asc" } },
      bundleComponents: {
        include: { component: { select: { title: true } } },
        orderBy: { sortOrder: "asc" },
      },
    },
  })
  if (!offering) throw new CommerceError("Offering not found.", "offeringId")
  return offering
}

// ---------------------------------------------------------------------------
// Client booking
// ---------------------------------------------------------------------------

export async function createClientOrder(input: unknown): Promise<ActionResult> {
  const session = await requireSession()
  let parsed
  try {
    parsed = clientOrderInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const offeringPreview = await prisma.offering.findUnique({
      where: { id: parsed.offeringId },
      select: { company: { select: { slug: true } } },
    })
    if (!offeringPreview) return safeError("Offering not found.")
    const store = await resolveCompanyStore(
      offeringPreview.company.slug,
      session.user.id
    )
    if (!store) return safeError("This offering is not available.")

    const requestedDate = parsed.requestedDate
      ? parseDateKeyStart(parsed.requestedDate)
      : null
    if (parsed.requestedDate && !requestedDate) {
      return {
        ok: false,
        formError: "Please check the form.",
        fieldErrors: { requestedDate: ["Enter a valid date."] },
      }
    }

    const orderId = await prisma.$transaction(async (tx) => {
      const offering = await loadPublishedOffering(
        tx,
        parsed.offeringId,
        store.id
      )
      const currency = await tx.financeCurrency.findUniqueOrThrow({
        where: { id: offering.currencyId },
      })
      const total = offering.price.mul(parsed.quantity)
      assertScale(total, currency.decimalPlaces, "Total")

      const client = await findOrCreateClient(tx, store.id, {
        userId: session.user.id,
        displayName:
          session.user.publicName ?? session.user.name ?? session.user.email,
        email: session.user.email,
        phone: parsed.phone ?? null,
      })

      const id = await createOrderCore(tx, {
        offering,
        companyId: store.id,
        clientId: client.id,
        buyerUserId: session.user.id,
        source: "CLIENT_BOOKING",
        quantity: parsed.quantity,
        totalAmount: total,
        requirementsNote: parsed.requirementsNote ?? null,
        requestedDate,
        clientName: client.displayName,
        clientEmail: client.email,
        clientPhone: client.phone,
      })
      await activateIfEligible(tx, id)
      return id
    })

    revalidateOrderPaths(orderId)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

// ---------------------------------------------------------------------------
// Staff manual sales + payment verification
// ---------------------------------------------------------------------------

async function resolveSaleWalletId(
  session: AuthedTenant,
  currencyId: string,
  walletId?: string | null
): Promise<string> {
  const companyId = session.companyId
  if (walletId) {
    const wallet = await prisma.financeWallet.findFirst({
      where: { id: walletId, companyId, currencyId, archivedAt: null },
      select: { id: true },
    })
    if (!wallet) {
      throw new CommerceError(
        "Choose an active wallet in the offering's currency.",
        "walletId"
      )
    }
    return wallet.id
  }
  const settings = await prisma.companyCommerceSettings.findUnique({
    where: { companyId },
    select: { defaultSalesWalletId: true },
  })
  if (settings?.defaultSalesWalletId) {
    const wallet = await prisma.financeWallet.findFirst({
      where: {
        id: settings.defaultSalesWalletId,
        companyId,
        currencyId,
        archivedAt: null,
      },
      select: { id: true },
    })
    if (wallet) return wallet.id
  }
  const main = await prisma.financeWallet.findFirst({
    where: { companyId, currencyId, archivedAt: null },
    orderBy: [{ isMain: "desc" }, { createdAt: "asc" }],
    select: { id: true },
  })
  if (!main) {
    throw new CommerceError(
      "This company has no active wallet in the offering's currency. Create one in Finance first.",
      "walletId"
    )
  }
  return main.id
}

async function recordOrderPayment(
  tx: Tx,
  session: AuthedTenant,
  order: { id: string; totalAmount: Money; offeringTitle: string },
  walletId: string,
  category: { categoryId?: string | null; newCategoryName?: string | null },
  note?: string | null
) {
  const scope = scopeOf(session)
  const transaction = await createSingleTransaction(tx, scope, {
    walletId,
    type: "INCOME",
    amount: order.totalAmount,
    category,
    occurredAt: new Date(),
    note: note ?? `Sale: ${order.offeringTitle} (order ${order.id.slice(-6)})`,
    tagNames: ["sale"],
  })
  await tx.order.update({
    where: { id: order.id },
    data: {
      financeTransactionId: transaction.id,
      paymentStatus: "PAID",
      paidVerifiedAt: new Date(),
      paidVerifiedByMembershipId: session.membershipId,
      paymentReference: undefined,
    },
  })
  await activateIfEligible(tx, order.id)
  return transaction.id
}

export async function createManualSale(input: unknown): Promise<ActionResult> {
  const session = await requireCommerceFeature("orders")
  let parsed
  try {
    parsed = manualSaleInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    if (parsed.recordAsPaid && !session.tenant.features.includes("payments")) {
      return safeError("Recording a payment requires the payments permission.")
    }
    const requestedDate = parsed.requestedDate
      ? parseDateKeyStart(parsed.requestedDate)
      : null
    if (parsed.requestedDate && !requestedDate) {
      return {
        ok: false,
        formError: "Please check the form.",
        fieldErrors: { requestedDate: ["Enter a valid date."] },
      }
    }
    const scope = scopeOf(session)
    if (parsed.recordAsPaid) await ensureFinanceSetup(scope)

    const orderId = await prisma.$transaction(async (tx) => {
      const offering = await loadPublishedOffering(
        tx,
        parsed.offeringId,
        session.companyId
      )
      const currency = await tx.financeCurrency.findUniqueOrThrow({
        where: { id: offering.currencyId },
      })

      let client
      if (parsed.clientId) {
        client = await tx.companyClient.findFirst({
          where: { id: parsed.clientId, companyId: session.companyId },
        })
        if (!client) throw new CommerceError("Client not found.", "clientId")
      } else {
        const name = parsed.clientName?.trim()
        if (!name) {
          throw new CommerceError(
            "Choose an existing client or enter a client name.",
            "clientName"
          )
        }
        const existing = parsed.clientEmail
          ? await tx.companyClient.findFirst({
              where: {
                companyId: session.companyId,
                email: parsed.clientEmail,
              },
            })
          : null
        client =
          existing ??
          (await findOrCreateClient(tx, session.companyId, {
            displayName: name,
            email: parsed.clientEmail ?? null,
            phone: parsed.clientPhone ?? null,
          }))
      }

      let total = offering.price.mul(parsed.quantity)
      if (parsed.totalOverride?.trim()) {
        total = parseMoney(parsed.totalOverride)
        assertPositive(total, "Total")
      }
      assertScale(total, currency.decimalPlaces, "Total")

      const id = await createOrderCore(tx, {
        offering,
        companyId: session.companyId,
        clientId: client.id,
        buyerUserId: client.userId,
        source: "STAFF_MANUAL_SALE",
        quantity: parsed.quantity,
        totalAmount: total,
        requirementsNote: parsed.requirementsNote ?? null,
        requestedDate,
        createdByMembershipId: session.membershipId,
        projectManagerMembershipId: session.membershipId,
        clientName: client.displayName,
        clientEmail: client.email,
        clientPhone: client.phone,
      })

      if (parsed.recordAsPaid) {
        const walletId = await resolveSaleWalletId(
          session,
          offering.currencyId,
          parsed.walletId
        )
        await recordOrderPayment(
          tx,
          session,
          { id, totalAmount: total, offeringTitle: offering.title },
          walletId,
          parsed.categoryId
            ? { categoryId: parsed.categoryId }
            : { newCategoryName: "sales" }
        )
      } else {
        await activateIfEligible(tx, id)
      }
      return id
    })

    revalidateOrderPaths(orderId, parsed.recordAsPaid)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

export async function verifyOrderPayment(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireCommerceFeature("payments")
  let parsed
  try {
    parsed = paymentVerifyInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, companyId: session.companyId },
      select: {
        id: true,
        totalAmount: true,
        currencyId: true,
        offeringTitle: true,
        paymentStatus: true,
        status: true,
      },
    })
    if (!order) return safeError("Order not found.")
    if (order.paymentStatus === "PAID") return { ok: true, id: orderId }
    if (order.paymentStatus === "REFUNDED" || order.status === "CANCELLED") {
      return safeError("This order can no longer be paid.")
    }

    const walletId = await resolveSaleWalletId(
      session,
      order.currencyId,
      parsed.walletId
    )
    const settings = await prisma.companyCommerceSettings.findUnique({
      where: { companyId: session.companyId },
      select: { defaultSalesCategoryId: true },
    })
    const category = parsed.categoryId
      ? { categoryId: parsed.categoryId }
      : settings?.defaultSalesCategoryId
        ? { categoryId: settings.defaultSalesCategoryId }
        : { newCategoryName: "sales" }

    await ensureFinanceSetup(scopeOf(session))
    const occurredAt = parsed.occurredAt
      ? parseDateTimeLocal(parsed.occurredAt)
      : new Date()
    if (parsed.occurredAt && !occurredAt) {
      return safeError("Enter a valid date and time.")
    }

    await prisma.$transaction(async (tx) => {
      const fresh = await tx.order.findUnique({
        where: { id: orderId },
        select: { paymentStatus: true, totalAmount: true, offeringTitle: true },
      })
      if (!fresh || fresh.paymentStatus === "PAID") return
      const scope = scopeOf(session)
      const transaction = await createSingleTransaction(tx, scope, {
        walletId,
        type: "INCOME",
        amount: fresh.totalAmount,
        category,
        occurredAt: occurredAt ?? new Date(),
        note:
          parsed.note ??
          `Sale: ${fresh.offeringTitle} (order ${orderId.slice(-6)})`,
        tagNames: ["sale"],
      })
      await tx.order.update({
        where: { id: orderId },
        data: {
          financeTransactionId: transaction.id,
          paymentStatus: "PAID",
          paidVerifiedAt: new Date(),
          paidVerifiedByMembershipId: session.membershipId,
        },
      })
      await activateIfEligible(tx, orderId)
    })

    revalidateOrderPaths(orderId, true)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

export async function claimOrderPayment(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireSession()
  let parsed
  try {
    parsed = paymentClaimInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, buyerUserId: session.user.id },
      select: { id: true, paymentStatus: true, status: true },
    })
    if (!order) return safeError("Order not found.")
    if (order.paymentStatus === "PAID") return safeError("Already paid.")
    if (order.status === "CANCELLED")
      return safeError("This order was cancelled.")
    if (order.paymentStatus === "REFUNDED") {
      return safeError("This order was refunded.")
    }

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: "PAYMENT_CLAIMED",
          paymentReference: parsed.reference,
          paymentClaimNote: parsed.note ?? null,
          paymentClaimedAt:
            order.paymentStatus === "PAYMENT_CLAIMED" ? undefined : new Date(),
        },
      })
      await tx.orderStepHistory.create({
        data: {
          orderId,
          label: "Payment claimed by client",
          kind: "CUSTOM",
          note: `${parsed.reference}${parsed.note ? ` — ${parsed.note}` : ""}`,
          actorUserId: session.user.id,
          actorType: "CLIENT",
        },
      })
    })

    revalidateOrderPaths(orderId)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

// ---------------------------------------------------------------------------
// Workflow transitions
// ---------------------------------------------------------------------------

type TransitionActor =
  { kind: "client"; userId: string } | { kind: "staff"; session: AuthedTenant }

function canStaffTransition(
  session: AuthedTenant,
  order: { projectManagerMembershipId: string | null },
  step: { actorType: string; assigneeMembershipId: string | null }
) {
  const isAdmin = session.tenant.isCompanyAdmin
  const isPm = order.projectManagerMembershipId === session.membershipId
  const hasOrders = session.tenant.features.includes("orders")
  const hasTasks = session.tenant.features.includes("tasks")

  switch (step.actorType) {
    case "CLIENT":
      // Client-review steps are acted on by the buyer only.
      return false
    case "PROJECT_MANAGER":
      return isAdmin || isPm || (!order.projectManagerMembershipId && hasOrders)
    case "ASSIGNEE":
      return (
        isAdmin || isPm || step.assigneeMembershipId === session.membershipId
      )
    default: // STAFF
      return isAdmin || isPm || hasOrders || hasTasks
  }
}

async function executeTransition(
  orderId: string,
  input: unknown,
  actor: TransitionActor
): Promise<ActionResult> {
  let parsed
  try {
    parsed = stepTransitionInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          buyerUserId: true,
          projectManagerMembershipId: true,
          paymentStatus: true,
          paymentTiming: true,
          status: true,
        },
      })
      if (!order) throw new CommerceError("Order not found.")
      if (order.status === "COMPLETED" || order.status === "CANCELLED") {
        throw new CommerceError("This order is already closed.")
      }

      const transition = await tx.orderWorkflowTransition.findFirst({
        where: { id: parsed.transitionId, orderId },
        include: { fromStep: true },
      })
      if (!transition) throw new CommerceError("Transition not found.")
      const fromStep = transition.fromStep
      if (fromStep.status !== "ACTIVE") {
        throw new CommerceError("That step is not currently active.")
      }

      if (actor.kind === "client") {
        if (
          order.buyerUserId !== actor.userId ||
          fromStep.actorType !== "CLIENT"
        ) {
          throw new CommerceError("This step is not yours to action.")
        }
      } else if (!canStaffTransition(actor.session, order, fromStep)) {
        throw new CommerceError(
          "You do not have permission to action this step."
        )
      }

      if (transition.requiresNote && !parsed.note?.trim()) {
        throw new CommerceError(
          "A note is required for this transition.",
          "note"
        )
      }

      const completesOrder = !transition.toStepId
      if (
        (fromStep.requiresPayment || completesOrder) &&
        order.paymentTiming === "BEFORE_COMPLETION" &&
        order.paymentStatus !== "PAID"
      ) {
        throw new CommerceError(
          "Payment must be verified before this step can finish."
        )
      }
      if (
        fromStep.requiresPayment &&
        order.paymentTiming === "BEFORE_FULFILLMENT" &&
        order.paymentStatus !== "PAID"
      ) {
        throw new CommerceError(
          "Payment must be verified before this step can finish."
        )
      }

      const isPrivileged =
        actor.kind === "staff" &&
        (actor.session.tenant.isCompanyAdmin ||
          order.projectManagerMembershipId === actor.session.membershipId)
      if (
        (!parsed.overrideTasks && !isPrivileged) ||
        parsed.overrideTasks === false
      ) {
        // Task gate: required tasks of the current visit must be finished,
        // unless the caller explicitly overrides (PM/admin only).
        if (!parsed.overrideTasks) {
          const open = await tx.orderTask.count({
            where: {
              orderStepId: fromStep.id,
              isRequired: true,
              stepVisitNumber: fromStep.visitCount,
              status: { notIn: ["DONE", "CANCELLED"] },
            },
          })
          if (open > 0) {
            throw new CommerceError(
              `${open} required task${open === 1 ? "" : "s"} still open on this step. Complete them or use an override with a note.`
            )
          }
        }
      }
      if (parsed.overrideTasks && !isPrivileged) {
        throw new CommerceError(
          "Only the project manager or a company admin can override open tasks."
        )
      }

      const now = new Date()
      await tx.orderWorkflowStep.update({
        where: { id: fromStep.id },
        data: { status: "COMPLETED", completedAt: now },
      })

      let toStepName: string | null = null
      if (transition.toStepId) {
        const target = await tx.orderWorkflowStep.update({
          where: { id: transition.toStepId },
          data: {
            status: "ACTIVE",
            enteredAt: now,
            completedAt: null,
            visitCount: { increment: 1 },
          },
          select: { name: true },
        })
        toStepName = target.name
        await tx.order.update({
          where: { id: orderId },
          data: { status: "IN_PROGRESS" },
        })
      } else {
        await tx.orderWorkflowStep.updateMany({
          where: { orderId, status: "PENDING" },
          data: { status: "SKIPPED" },
        })
        await tx.order.update({
          where: { id: orderId },
          data: { status: "COMPLETED", actualCompletedAt: now },
        })
      }

      await tx.orderStepHistory.create({
        data: {
          orderId,
          fromStepId: fromStep.id,
          toStepId: transition.toStepId,
          fromStepName: fromStep.name,
          toStepName,
          label: transition.label,
          kind: transition.kind,
          note: parsed.note ?? null,
          actorUserId:
            actor.kind === "client" ? actor.userId : actor.session.user.id,
          actorMembershipId:
            actor.kind === "staff" ? actor.session.membershipId : null,
          actorType: actor.kind === "client" ? "CLIENT" : "STAFF",
        },
      })
    })

    revalidateOrderPaths(orderId)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

export async function transitionStaffOrderStep(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireCommerceFeature("orders")
  // Workers with only tasks may also action steps assigned to them; the
  // per-step authorization inside executeTransition decides.
  return executeTransition(orderId, input, { kind: "staff", session })
}

export async function transitionWorkerOrderStep(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireCommerceFeature("tasks")
  return executeTransition(orderId, input, { kind: "staff", session })
}

export async function transitionClientOrderStep(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireSession()
  return executeTransition(orderId, input, {
    kind: "client",
    userId: session.user.id,
  })
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export async function createOrderTask(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireCommerceFeature("tasks")
  let parsed
  try {
    parsed = taskInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, companyId: session.companyId },
      select: { id: true, projectManagerMembershipId: true },
    })
    if (!order) return safeError("Order not found.")
    const isPm = order.projectManagerMembershipId === session.membershipId
    if (
      !session.tenant.isCompanyAdmin &&
      !isPm &&
      !session.tenant.features.includes("orders")
    ) {
      return safeError("Only the PM or an orders manager can create tasks.")
    }

    let stepVisitNumber: number | null = null
    if (parsed.orderStepId) {
      const step = await prisma.orderWorkflowStep.findFirst({
        where: { id: parsed.orderStepId, orderId },
        select: { visitCount: true },
      })
      if (!step) return safeError("Step not found on this order.")
      stepVisitNumber = step.visitCount > 0 ? step.visitCount : 1
    }
    if (parsed.parentTaskId) {
      const parent = await prisma.orderTask.findFirst({
        where: { id: parsed.parentTaskId, orderId },
        select: { parentTaskId: true, orderStepId: true },
      })
      if (!parent) return safeError("Parent task not found.")
      if (parent.parentTaskId) {
        return safeError("Subtasks can only be nested one level deep.")
      }
      if (!parsed.orderStepId && parent.orderStepId) {
        parsed = { ...parsed, orderStepId: parent.orderStepId }
        stepVisitNumber = null
      }
    }
    if (parsed.assigneeMembershipId) {
      const member = await prisma.companyMembership.findFirst({
        where: {
          id: parsed.assigneeMembershipId,
          companyId: session.companyId,
          disabled: false,
        },
        select: { id: true },
      })
      if (!member) return safeError("Assignee not found in this company.")
    }
    const dueAt = parsed.dueAt ? parseDateTimeLocal(parsed.dueAt) : null
    if (parsed.dueAt && !dueAt) {
      return {
        ok: false,
        formError: "Please check the form.",
        fieldErrors: { dueAt: ["Enter a valid date and time."] },
      }
    }

    const task = await prisma.orderTask.create({
      data: {
        companyId: session.companyId,
        orderId,
        orderStepId: parsed.orderStepId ?? null,
        parentTaskId: parsed.parentTaskId ?? null,
        title: parsed.title,
        description: parsed.description ?? "",
        priority: parsed.priority,
        isRequired: parsed.isRequired,
        assigneeMembershipId: parsed.assigneeMembershipId ?? null,
        createdByMembershipId: session.membershipId,
        dueAt,
        stepVisitNumber,
      },
      select: { id: true },
    })
    revalidateOrderPaths(orderId)
    return { ok: true, id: task.id }
  } catch (error) {
    return validationError(error)
  }
}

function canManageTask(
  session: AuthedTenant,
  task: {
    assigneeMembershipId: string | null
    order: { projectManagerMembershipId: string | null }
  }
) {
  return (
    session.tenant.isCompanyAdmin ||
    task.order.projectManagerMembershipId === session.membershipId ||
    task.assigneeMembershipId === session.membershipId ||
    session.tenant.features.includes("orders")
  )
}

export async function updateOrderTaskStatus(
  taskId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireCommerceFeature("tasks")
  let parsed
  try {
    parsed = taskStatusInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const task = await prisma.orderTask.findFirst({
      where: { id: taskId, companyId: session.companyId },
      include: {
        order: { select: { projectManagerMembershipId: true, id: true } },
      },
    })
    if (!task) return safeError("Task not found.")
    if (!canManageTask(session, task)) {
      return safeError("This task is not assigned to you.")
    }
    await prisma.orderTask.update({
      where: { id: taskId },
      data: {
        status: parsed.status,
        completedAt: parsed.status === "DONE" ? new Date() : null,
      },
    })
    revalidateOrderPaths(task.order.id)
    return { ok: true, id: taskId }
  } catch (error) {
    return validationError(error)
  }
}

export async function assignOrderTask(
  taskId: string,
  assigneeMembershipId: string | null
): Promise<ActionResult> {
  const session = await requireCommerceFeature("tasks")
  try {
    const task = await prisma.orderTask.findFirst({
      where: { id: taskId, companyId: session.companyId },
      include: {
        order: { select: { projectManagerMembershipId: true, id: true } },
      },
    })
    if (!task) return safeError("Task not found.")
    if (!canManageTask(session, task)) {
      return safeError("You cannot reassign this task.")
    }
    if (assigneeMembershipId) {
      const member = await prisma.companyMembership.findFirst({
        where: {
          id: assigneeMembershipId,
          companyId: session.companyId,
          disabled: false,
        },
        select: { id: true },
      })
      if (!member) return safeError("Assignee not found in this company.")
    }
    await prisma.orderTask.update({
      where: { id: taskId },
      data: { assigneeMembershipId },
    })
    revalidateOrderPaths(task.order.id)
    return { ok: true, id: taskId }
  } catch (error) {
    return validationError(error)
  }
}

export async function clonePreviousStepTasks(
  orderId: string,
  stepId: string
): Promise<ActionResult> {
  const session = await requireCommerceFeature("orders")
  try {
    const step = await prisma.orderWorkflowStep.findFirst({
      where: { id: stepId, orderId, order: { companyId: session.companyId } },
      select: { id: true, visitCount: true },
    })
    if (!step) return safeError("Step not found.")
    const previous = await prisma.orderTask.findMany({
      where: {
        orderStepId: stepId,
        parentTaskId: null,
        status: { not: "CANCELLED" },
        stepVisitNumber: { not: step.visitCount },
      },
    })
    if (!previous.length) {
      return safeError("No tasks from a previous visit to clone.")
    }
    await prisma.orderTask.createMany({
      data: previous.map((t) => ({
        companyId: session.companyId,
        orderId,
        orderStepId: stepId,
        title: t.title,
        description: t.description,
        priority: t.priority,
        isRequired: t.isRequired,
        assigneeMembershipId: t.assigneeMembershipId,
        createdByMembershipId: session.membershipId,
        stepVisitNumber: step.visitCount,
        sortOrder: t.sortOrder,
      })),
    })
    revalidateOrderPaths(orderId)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

// ---------------------------------------------------------------------------
// Assignment + cancellation
// ---------------------------------------------------------------------------

export async function assignOrderManager(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireCommerceFeature("orders")
  let parsed
  try {
    parsed = assignOrderInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    if (parsed.projectManagerMembershipId) {
      const member = await prisma.companyMembership.findFirst({
        where: {
          id: parsed.projectManagerMembershipId,
          companyId: session.companyId,
          disabled: false,
        },
        select: { id: true },
      })
      if (!member)
        return safeError("Project manager not found in this company.")
    }
    const order = await prisma.order.findFirst({
      where: { id: orderId, companyId: session.companyId },
      select: { id: true },
    })
    if (!order) return safeError("Order not found.")

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { projectManagerMembershipId: parsed.projectManagerMembershipId },
      })
      if (parsed.projectManagerMembershipId) {
        await tx.orderWorkflowStep.updateMany({
          where: {
            orderId,
            status: "ACTIVE",
            actorType: { in: ["PROJECT_MANAGER", "ASSIGNEE"] },
            assigneeMembershipId: null,
          },
          data: { assigneeMembershipId: parsed.projectManagerMembershipId },
        })
      }
    })
    revalidateOrderPaths(orderId)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

export async function assignOrderStep(
  orderId: string,
  stepId: string,
  assigneeMembershipId: string | null
): Promise<ActionResult> {
  const session = await requireCommerceFeature("orders")
  try {
    const step = await prisma.orderWorkflowStep.findFirst({
      where: { id: stepId, orderId, order: { companyId: session.companyId } },
      select: { id: true },
    })
    if (!step) return safeError("Step not found.")
    if (assigneeMembershipId) {
      const member = await prisma.companyMembership.findFirst({
        where: {
          id: assigneeMembershipId,
          companyId: session.companyId,
          disabled: false,
        },
        select: { id: true },
      })
      if (!member) return safeError("Assignee not found in this company.")
    }
    await prisma.orderWorkflowStep.update({
      where: { id: stepId },
      data: { assigneeMembershipId },
    })
    revalidateOrderPaths(orderId)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}

export async function cancelOrder(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  const session = await requireCommerceFeature("orders")
  let parsed
  try {
    parsed = cancelOrderInputSchema.parse(input)
  } catch (error) {
    return validationError(error)
  }
  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, companyId: session.companyId },
      include: {
        financeTransaction: { select: { walletId: true } },
      },
    })
    if (!order) return safeError("Order not found.")
    if (order.status === "COMPLETED" || order.status === "CANCELLED") {
      return safeError("This order is already closed.")
    }
    const isPaid = order.paymentStatus === "PAID"
    if (isPaid && !session.tenant.features.includes("payments")) {
      return safeError(
        "Cancelling a paid order requires the payments permission."
      )
    }
    if (isPaid) await ensureFinanceSetup(scopeOf(session))

    await prisma.$transaction(async (tx) => {
      if (isPaid) {
        const walletId =
          parsed.walletId ?? order.financeTransaction?.walletId ?? null
        if (!walletId) {
          throw new CommerceError("Choose a wallet for the refund.", "walletId")
        }
        await createSingleTransaction(tx, scopeOf(session), {
          walletId,
          type: "EXPENSE",
          amount: order.totalAmount,
          category: { newCategoryName: "refunds" },
          occurredAt: new Date(),
          note: `Refund for cancelled order ${orderId.slice(-6)}: ${order.offeringTitle}`,
          tagNames: ["refund"],
        })
      }
      await tx.orderWorkflowStep.updateMany({
        where: { orderId, status: { in: ["PENDING", "ACTIVE"] } },
        data: { status: "CANCELLED" },
      })
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: "CANCELLED",
          paymentStatus: isPaid ? "REFUNDED" : order.paymentStatus,
          cancelledAt: new Date(),
          cancellationNote: parsed.note ?? null,
        },
      })
      await tx.orderStepHistory.create({
        data: {
          orderId,
          label: isPaid ? "Order cancelled (refunded)" : "Order cancelled",
          kind: "CUSTOM",
          note: parsed.note ?? null,
          actorUserId: session.user.id,
          actorMembershipId: session.membershipId,
          actorType: "STAFF",
        },
      })
    })

    revalidateOrderPaths(orderId, isPaid)
    return { ok: true, id: orderId }
  } catch (error) {
    return validationError(error)
  }
}
