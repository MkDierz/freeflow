import { z } from "zod"

import { slugify } from "@/lib/content"

const optionalString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value === "" ? null : value || null))

export const tagInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  slug: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((value) => value || null),
  description: optionalString.pipe(z.string().max(240).nullable()),
})

export type TagInput = z.infer<typeof tagInputSchema>

export function normalizeTagInput(input: TagInput) {
  return { ...input, slug: slugify(input.slug || input.name) }
}
