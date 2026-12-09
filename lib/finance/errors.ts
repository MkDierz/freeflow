/** User-facing ledger/validation error, optionally tagged with a form field. */
export class FinanceError extends Error {
  field?: string
  constructor(message: string, field?: string) {
    super(message)
    this.name = "FinanceError"
    this.field = field
  }
}
