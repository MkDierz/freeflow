"use server"

import {
  createCurrency,
  createMasterCategory,
  createMasterFinanceTag,
  deleteCurrency,
  deleteMasterCategory,
  deleteMasterFinanceTag,
  updateCurrency,
  updateMasterCategory,
  updateMasterFinanceTag,
} from "@/lib/finance/admin"
import type { FinanceActionResult } from "@/lib/finance/mutations"

function value(formData: FormData, key: string) {
  const result = formData.get(key)
  return typeof result === "string" ? result : ""
}

function checked(formData: FormData, key: string) {
  const raw = value(formData, key)
  return raw === "on" || raw === "true"
}

function currencyInputFromFormData(formData: FormData) {
  return {
    code: value(formData, "code"),
    name: value(formData, "name"),
    symbol: value(formData, "symbol"),
    decimalPlaces: value(formData, "decimalPlaces"),
    isActive: checked(formData, "isActive"),
    isDefault: checked(formData, "isDefault"),
  }
}

export async function createCurrencyForm(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return createCurrency(currencyInputFromFormData(formData))
}

export async function updateCurrencyForm(
  id: string,
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return updateCurrency(id, currencyInputFromFormData(formData))
}

export async function deleteCurrencyAction(
  id: string
): Promise<FinanceActionResult> {
  return deleteCurrency(id)
}

function masterCategoryInputFromFormData(formData: FormData) {
  const parentId = value(formData, "parentId")
  return {
    name: value(formData, "name"),
    parentId: parentId.trim() ? parentId : null,
  }
}

export async function createMasterCategoryForm(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return createMasterCategory(masterCategoryInputFromFormData(formData))
}

export async function updateMasterCategoryForm(
  id: string,
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return updateMasterCategory(id, masterCategoryInputFromFormData(formData))
}

export async function deleteMasterCategoryAction(
  id: string
): Promise<FinanceActionResult> {
  return deleteMasterCategory(id)
}

export async function createMasterFinanceTagForm(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return createMasterFinanceTag({ slug: value(formData, "slug") })
}

export async function updateMasterFinanceTagForm(
  id: string,
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return updateMasterFinanceTag(id, { slug: value(formData, "slug") })
}

export async function deleteMasterFinanceTagAction(
  id: string
): Promise<FinanceActionResult> {
  return deleteMasterFinanceTag(id)
}
