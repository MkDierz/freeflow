"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { requireSession } from "@/lib/auth/session"
import { prisma } from "@/lib/db"

export type ProfileActionResult =
  | { ok: true }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string[]> }

const profileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  publicName: z
    .string()
    .trim()
    .max(120)
    .transform((value) => (value ? value : null)),
})

function value(formData: FormData, key: string) {
  const result = formData.get(key)
  return typeof result === "string" ? result : ""
}

export async function updateProfileForm(
  _prevState: ProfileActionResult,
  formData: FormData
): Promise<ProfileActionResult> {
  const session = await requireSession()

  let parsed
  try {
    parsed = profileSchema.parse({
      name: value(formData, "name"),
      publicName: value(formData, "publicName"),
    })
  } catch (error) {
    if (error && typeof error === "object" && "issues" in error) {
      const issues = (
        error as {
          issues: Array<{ path: (string | number)[]; message: string }>
        }
      ).issues
      const fieldErrors: Record<string, string[]> = {}
      for (const issue of issues) {
        const key = String(issue.path[0] ?? "form")
        fieldErrors[key] ??= []
        fieldErrors[key].push(issue.message)
      }
      return {
        ok: false,
        formError: "Please check the form.",
        fieldErrors,
      }
    }
    return { ok: false, formError: "Something went wrong. Please try again." }
  }

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { name: parsed.name, publicName: parsed.publicName },
    })
  } catch {
    return { ok: false, formError: "Something went wrong. Please try again." }
  }

  revalidatePath("/profile")
  revalidatePath("/")
  revalidatePath("/posts")
  revalidatePath("/post/[slug]", "page")
  return { ok: true }
}
