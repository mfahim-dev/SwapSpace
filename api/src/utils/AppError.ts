// An error we throw on purpose, with an HTTP status and a stable code.
// The error middleware turns it into: { "error": { "code", "message", "details" } }
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}
