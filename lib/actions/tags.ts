"use server"

import { createTag as createTagMutation } from "@/lib/tags"
import { updateTag as updateTagMutation } from "@/lib/tags"
import { deleteTag as deleteTagMutation } from "@/lib/tags"
import type { ActionResult } from "@/lib/tags"

export async function deleteTag(id: string): Promise<ActionResult> {
  return deleteTagMutation(id)
}

function value(formData: FormData, key: string) {
  const result = formData.get(key)
  return typeof result === "string" ? result : ""
}

function tagInputFromFormData(formData: FormData) {
  return {
    name: value(formData, "name"),
    slug: value(formData, "slug"),
    description: value(formData, "description"),
  }
}

export async function createTagForm(
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  return createTagMutation(tagInputFromFormData(formData))
}

export async function updateTagForm(
  id: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  return updateTagMutation(id, tagInputFromFormData(formData))
}
