export class CommerceError extends Error {
  field?: string

  constructor(message: string, field?: string) {
    super(message)
    this.name = "CommerceError"
    this.field = field
  }
}
