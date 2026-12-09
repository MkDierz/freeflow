"use server"

import {
  adjustBalance,
  createTransaction,
  createUserCategory,
  createWallet,
  deleteTransaction,
  setCategoryHidden,
  setMainWallet,
  setWalletArchived,
  updateTransaction,
  updateWallet,
  type FinanceActionResult,
} from "@/lib/finance/mutations"

function value(formData: FormData, key: string) {
  const result = formData.get(key)
  return typeof result === "string" ? result : ""
}

function optionalValue(formData: FormData, key: string) {
  const raw = value(formData, key)
  return raw.trim() ? raw : null
}

function checked(formData: FormData, key: string) {
  const raw = value(formData, key)
  return raw === "on" || raw === "true"
}

export async function createWalletForm(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return createWallet({
    name: value(formData, "name"),
    currencyId: value(formData, "currencyId"),
    initialBalance: value(formData, "initialBalance") || "0",
    makeMain: checked(formData, "makeMain"),
  })
}

export async function updateWalletForm(
  id: string,
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  const initialBalance = value(formData, "initialBalance")
  return updateWallet(id, {
    name: value(formData, "name"),
    initialBalance: initialBalance.trim() ? initialBalance : undefined,
  })
}

export async function adjustBalanceForm(
  walletId: string,
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return adjustBalance(walletId, {
    targetActualBalance: value(formData, "targetActualBalance"),
    occurredAt: value(formData, "occurredAt"),
    note: value(formData, "note"),
    tags: value(formData, "tags"),
  })
}

function transactionInputFromFormData(formData: FormData) {
  return {
    mode: value(formData, "mode") === "transfer" ? "transfer" : "single",
    type: optionalValue(formData, "type"),
    walletId: optionalValue(formData, "walletId"),
    amount: optionalValue(formData, "amount"),
    sourceWalletId: optionalValue(formData, "sourceWalletId"),
    destinationWalletId: optionalValue(formData, "destinationWalletId"),
    sourceAmount: optionalValue(formData, "sourceAmount"),
    destinationAmount: optionalValue(formData, "destinationAmount"),
    categoryId: optionalValue(formData, "categoryId"),
    newCategoryName: value(formData, "newCategoryName"),
    newCategoryParentId: optionalValue(formData, "newCategoryParentId"),
    occurredAt: value(formData, "occurredAt"),
    note: value(formData, "note"),
    tags: value(formData, "tags"),
  }
}

export async function createTransactionForm(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return createTransaction(transactionInputFromFormData(formData))
}

export async function updateTransactionForm(
  id: string,
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return updateTransaction(id, transactionInputFromFormData(formData))
}

export async function createCategoryForm(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  return createUserCategory({
    name: value(formData, "name"),
    parentId: optionalValue(formData, "parentId"),
  })
}

export async function setMainWalletAction(
  id: string
): Promise<FinanceActionResult> {
  return setMainWallet(id)
}

export async function setWalletArchivedAction(
  id: string,
  archived: boolean
): Promise<FinanceActionResult> {
  return setWalletArchived(id, archived)
}

export async function deleteTransactionAction(
  id: string
): Promise<FinanceActionResult> {
  return deleteTransaction(id)
}

export async function setCategoryHiddenAction(
  categoryId: string,
  hidden: boolean
): Promise<FinanceActionResult> {
  return setCategoryHidden(categoryId, hidden)
}
