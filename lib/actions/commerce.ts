"use server"

import {
  deleteOffering,
  setOfferingStatus,
  updateCommerceSettings,
  upsertOffering,
} from "@/lib/commerce/offerings"
import {
  assignOrderManager,
  assignOrderStep,
  assignOrderTask,
  cancelOrder,
  claimOrderPayment,
  clonePreviousStepTasks,
  createClientOrder,
  createManualSale,
  createOrderTask,
  transitionClientOrderStep,
  transitionStaffOrderStep,
  transitionWorkerOrderStep,
  updateOrderTaskStatus,
  verifyOrderPayment,
} from "@/lib/commerce/orders"
import type { ActionResult } from "@/lib/posts/mutations"

export async function upsertOfferingAction(
  input: unknown,
  offeringId?: string
): Promise<ActionResult> {
  return upsertOffering(input, offeringId)
}

export async function setOfferingStatusAction(
  id: string,
  status: "PUBLISHED" | "DRAFT" | "ARCHIVED"
): Promise<ActionResult> {
  return setOfferingStatus(id, status)
}

export async function deleteOfferingAction(id: string): Promise<ActionResult> {
  return deleteOffering(id)
}

export async function updateCommerceSettingsAction(
  input: unknown
): Promise<ActionResult> {
  return updateCommerceSettings(input)
}

export async function createManualSaleAction(
  input: unknown
): Promise<ActionResult> {
  return createManualSale(input)
}

export async function createClientOrderAction(
  input: unknown
): Promise<ActionResult> {
  return createClientOrder(input)
}

export async function verifyOrderPaymentAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return verifyOrderPayment(orderId, input)
}

export async function claimOrderPaymentAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return claimOrderPayment(orderId, input)
}

export async function transitionStaffOrderStepAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return transitionStaffOrderStep(orderId, input)
}

export async function transitionWorkerOrderStepAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return transitionWorkerOrderStep(orderId, input)
}

export async function transitionClientOrderStepAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return transitionClientOrderStep(orderId, input)
}

export async function createOrderTaskAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return createOrderTask(orderId, input)
}

export async function updateOrderTaskStatusAction(
  taskId: string,
  input: unknown
): Promise<ActionResult> {
  return updateOrderTaskStatus(taskId, input)
}

export async function assignOrderTaskAction(
  taskId: string,
  assigneeMembershipId: string | null
): Promise<ActionResult> {
  return assignOrderTask(taskId, assigneeMembershipId)
}

export async function clonePreviousStepTasksAction(
  orderId: string,
  stepId: string
): Promise<ActionResult> {
  return clonePreviousStepTasks(orderId, stepId)
}

export async function assignOrderManagerAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return assignOrderManager(orderId, input)
}

export async function assignOrderStepAction(
  orderId: string,
  stepId: string,
  assigneeMembershipId: string | null
): Promise<ActionResult> {
  return assignOrderStep(orderId, stepId, assigneeMembershipId)
}

export async function cancelOrderAction(
  orderId: string,
  input: unknown
): Promise<ActionResult> {
  return cancelOrder(orderId, input)
}
