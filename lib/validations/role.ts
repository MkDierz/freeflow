import { z } from "zod"

import { slugify } from "@/lib/content"

export const roleInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  key: z.string().trim().max(80).optional().nullable(),
  description: z
    .string()
    .trim()
    .max(240)
    .optional()
    .nullable()
    .or(z.literal("")),
  disabled: z.boolean().default(false),
  featureIds: z.array(z.string()).default([]),
})

export type RoleInput = z.infer<typeof roleInputSchema>

export function normalizeRoleInput(input: RoleInput) {
  return {
    ...input,
    key: slugify(input.key || input.name) || `role-${Date.now().toString(36)}`,
  }
}
