"use server"

import {
  deleteWorkflowTemplate,
  getWorkflowTemplateForEdit,
  saveWorkflowTemplate,
} from "@/lib/commerce/workflow-templates"
import type { ActionResult } from "@/lib/posts/mutations"

export async function saveWorkflowTemplateAction(
  input: unknown,
  templateId?: string
): Promise<ActionResult> {
  return saveWorkflowTemplate(input, templateId)
}

export async function deleteWorkflowTemplateAction(
  id: string
): Promise<ActionResult> {
  return deleteWorkflowTemplate(id)
}

/** Full graph for the offering form's "copy template to custom" action. */
export async function loadWorkflowTemplateGraphAction(id: string) {
  return getWorkflowTemplateForEdit(id)
}
