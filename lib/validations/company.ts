import { z } from "zod"

const slugSchema = z
  .string()
  .trim()
  .min(1, "Company slug is required")
  .max(80)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers, and single hyphens"
  )

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : null))
    .nullable()

export const companyCreateSchema = z.object({
  name: z.string().trim().min(2, "Company name is too short").max(80),
})

export const companySettingsSchema = z.object({
  name: z.string().trim().min(2, "Company name is too short").max(80),
  slug: slugSchema,
  blogVisibility: z.enum(["PUBLIC", "PRIVATE", "DISABLED"]),
  blogDisplayName: optionalText(80),
  blogDescription: optionalText(300),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .transform((value) => (value ? value : null))
    .nullable()
    .refine(
      (value) =>
        value === null ||
        value.startsWith("https://") ||
        value.startsWith("http://"),
      "Logo must be an absolute http(s) URL"
    ),
})

export type CompanyCreateInput = z.infer<typeof companyCreateSchema>
export type CompanySettingsInput = z.infer<typeof companySettingsSchema>
