import { FinanceError, ensureFinanceSetup } from "@/lib/finance/ledger"

/**
 * Run lazy finance provisioning for a page load, returning a user-facing
 * setup error message instead of throwing (pages render an alert).
 */
export async function setupFinanceForPage(
  userId: string
): Promise<string | null> {
  try {
    await ensureFinanceSetup(userId)
    return null
  } catch (error) {
    if (error instanceof FinanceError) return error.message
    return "Finance is not available right now. Please try again later."
  }
}
