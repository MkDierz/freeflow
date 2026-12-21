import { z } from "zod"

import { sanitizeRichText, slugify } from "@/lib/content"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null))

/** App-relative upload paths from the local storage driver (`/uploads/...`). */
function isUploadAssetPath(value: string) {
  return (
    value.startsWith("/uploads/") &&
    !value.includes("..") &&
    /^\/uploads\/[\w./-]+$/.test(value)
  )
}

/**
 * Asset URLs for uploaded covers: absolute http(s) OR app-relative
 * `/uploads/...` paths produced by the local storage driver.
 */
const optionalAssetUrl = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .nullable()
  .transform((value) => (value ? value : null))
  .refine(
    (value) =>
      value === null ||
      /^https?:\/\/\S+$/.test(value) ||
      isUploadAssetPath(value),
    "Enter an absolute http(s) URL or an uploaded /uploads path"
  )

export const workflowStepInputSchema = z.object({
  key: z.string().trim().max(80).default(""),
  name: z.string().trim().min(1, "Step name is required").max(120),
  instructions: z.string().trim().max(2000).default(""),
  actorType: z.enum(["STAFF", "ASSIGNEE", "PROJECT_MANAGER", "CLIENT"]),
  clientVisible: z.boolean().default(false),
  isStart: z.boolean().default(false),
  isTerminal: z.boolean().default(false),
  requiresPayment: z.boolean().default(false),
  estimatedDurationMinutes: z
    .number()
    .int()
    .min(0)
    .max(60 * 24 * 365)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
})

export const workflowTransitionInputSchema = z.object({
  fromKey: z.string().trim().min(1),
  // Null/empty means "complete the order".
  toKey: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  label: z.string().trim().min(1).max(80),
  kind: z
    .enum(["COMPLETE", "APPROVE", "DECLINE", "REVERT", "CUSTOM"])
    .default("COMPLETE"),
  requiresNote: z.boolean().default(false),
})

export const offeringInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(180),
  slug: z
    .string()
    .trim()
    .max(180)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null)),
  type: z.enum(["PRODUCT", "SERVICE", "BUNDLE"]),
  summary: z.string().trim().min(1, "Summary is required").max(500),
  description: z.string().trim().min(1, "Description is required").max(20000),
  coverImage: optionalAssetUrl,
  coverImageAlt: optionalText(300),
  // Money crosses the boundary as a string at the currency's scale.
  price: z.string().trim().min(1, "Price is required"),
  currencyId: z.string().trim().min(1, "Choose a currency"),
  processingTimeDays: z.number().int().min(0).max(3650).default(0),
  processingTimeLabel: optionalText(120),
  paymentTiming: z
    .enum(["BEFORE_FULFILLMENT", "BEFORE_COMPLETION"])
    .default("BEFORE_FULFILLMENT"),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(100000).default(0),
  componentIds: z.array(z.string()).default([]),
  workflowSteps: z.array(workflowStepInputSchema).max(50).default([]),
  workflowTransitions: z
    .array(workflowTransitionInputSchema)
    .max(200)
    .default([]),
  // Live workflow template link (company-validated server-side); when set,
  // the offering runs the template graph instead of its own definitions.
  workflowTemplateId: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .optional()
    .transform((value) => (value ? value : null)),
  intent: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
})

export type OfferingInput = z.infer<typeof offeringInputSchema>

export function normalizeOfferingInput(input: OfferingInput): OfferingInput {
  const steps = input.workflowSteps.map((step, index) => {
    const key = slugify(step.key || step.name) || `step-${index + 1}`
    return { ...step, key, instructions: step.instructions ?? "" }
  })
  return {
    ...input,
    slug: slugify(input.slug || input.title),
    description: sanitizeRichText(input.description),
    workflowSteps: steps,
    workflowTransitions: input.workflowTransitions.map((t) => ({
      ...t,
      toKey: t.toKey ? slugify(t.toKey) : null,
      fromKey: slugify(t.fromKey),
    })),
  }
}

export const workflowTemplateInputSchema = z.object({
  name: z.string().trim().min(1, "Template name is required.").max(120),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((value) => value ?? ""),
  workflowSteps: z.array(workflowStepInputSchema).default([]),
  workflowTransitions: z.array(workflowTransitionInputSchema).default([]),
})

export type WorkflowTemplateInput = z.infer<typeof workflowTemplateInputSchema>

/** Same key normalization as offerings (slugified step/transition keys). */
export function normalizeWorkflowTemplateInput(
  input: WorkflowTemplateInput
): WorkflowTemplateInput {
  const steps = input.workflowSteps.map((step, index) => {
    const key = slugify(step.key || step.name) || `step-${index + 1}`
    return { ...step, key, instructions: step.instructions ?? "" }
  })
  return {
    ...input,
    workflowSteps: steps,
    workflowTransitions: input.workflowTransitions.map((t) => ({
      ...t,
      toKey: t.toKey ? slugify(t.toKey) : null,
      fromKey: slugify(t.fromKey),
    })),
  }
}

export const commerceSettingsInputSchema = z.object({
  storeVisibility: z.enum(["PUBLIC", "PRIVATE", "DISABLED"]),
  storeDisplayName: optionalText(80),
  storeDescription: optionalText(300),
  paymentInstructions: optionalText(2000),
  defaultSalesWalletId: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null)),
  defaultSalesCategoryId: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null)),
})

export type CommerceSettingsInput = z.infer<typeof commerceSettingsInputSchema>

export const manualSaleInputSchema = z.object({
  offeringId: z.string().trim().min(1, "Choose an offering"),
  quantity: z.number().int().min(1).max(10000).default(1),
  // Staff may override the catalog total when logging a sale offline.
  totalOverride: z.string().trim().max(40).optional().nullable(),
  clientId: z.string().trim().max(80).optional().nullable(),
  clientName: z.string().trim().max(160).optional().nullable(),
  clientEmail: z.string().trim().max(320).optional().nullable(),
  clientPhone: z.string().trim().max(60).optional().nullable(),
  requirementsNote: z.string().trim().max(2000).optional().nullable(),
  requestedDate: z.string().trim().max(20).optional().nullable(),
  recordAsPaid: z.boolean().default(false),
  walletId: z.string().trim().max(80).optional().nullable(),
  categoryId: z.string().trim().max(80).optional().nullable(),
})

export type ManualSaleInput = z.infer<typeof manualSaleInputSchema>

export const clientOrderInputSchema = z.object({
  offeringId: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(10000).default(1),
  requirementsNote: z.string().trim().max(2000).optional().nullable(),
  requestedDate: z.string().trim().max(20).optional().nullable(),
  phone: z.string().trim().max(60).optional().nullable(),
})

export type ClientOrderInput = z.infer<typeof clientOrderInputSchema>

export const paymentClaimInputSchema = z.object({
  reference: z.string().trim().min(1, "Enter the payment reference").max(200),
  note: z.string().trim().max(1000).optional().nullable(),
})

export const paymentVerifyInputSchema = z.object({
  walletId: z.string().trim().min(1, "Choose a wallet"),
  categoryId: z.string().trim().max(80).optional().nullable(),
  occurredAt: z.string().trim().max(30).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
})

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(240),
  description: z.string().trim().max(2000).default(""),
  orderStepId: z.string().trim().max(80).optional().nullable(),
  parentTaskId: z.string().trim().max(80).optional().nullable(),
  assigneeMembershipId: z.string().trim().max(80).optional().nullable(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  isRequired: z.boolean().default(true),
  dueAt: z.string().trim().max(30).optional().nullable(),
})

export type TaskInput = z.infer<typeof taskInputSchema>

export const taskStatusInputSchema = z.object({
  status: z.enum(["TODO", "IN_PROGRESS", "BLOCKED", "DONE", "CANCELLED"]),
})

export const stepTransitionInputSchema = z.object({
  transitionId: z.string().trim().min(1, "Choose a transition"),
  note: z.string().trim().max(2000).optional().nullable(),
  overrideTasks: z.boolean().default(false),
})

export const assignOrderInputSchema = z.object({
  projectManagerMembershipId: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null)),
})

export const cancelOrderInputSchema = z.object({
  note: z.string().trim().max(1000).optional().nullable(),
  walletId: z.string().trim().max(80).optional().nullable(),
})
