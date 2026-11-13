import type { z } from "zod";
import { AppError } from "./AppError.js";

export interface ValidationIssue {
  field: string | null; // null = about the body as a whole
  message: string;
}

// Turns Zod's detailed error into a short list clients can show next to form fields.
function toIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.flatMap((issue) => {
    if (issue.code === "unrecognized_keys") {
      // One entry per unknown field, e.g. someone sending { "role": "admin" }. Inside a
      // nested object the path is kept: { visibility: { email: … } } -> "visibility.email".
      return issue.keys.map((key) => ({ field: [...issue.path, key].join("."), message: "This field can't be set here" }));
    }
    return [{ field: issue.path.join(".") || null, message: issue.message }];
  });
}

// Validates untrusted input against a schema. Returns the cleaned, typed data
// (trimmed, normalised), or throws a 400 in the standard error format.
export function parseInput<Schema extends z.ZodType>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  throw new AppError(400, "VALIDATION_ERROR", "Some fields are invalid", {
    issues: toIssues(result.error),
  });
}

// A 400 about one field that only the service can check (e.g. "that category doesn't
// exist" needs the database). Same shape as parseInput's errors, so clients handle both
// the same way.
export function fieldError(field: string, message: string): AppError {
  return new AppError(400, "VALIDATION_ERROR", "Some fields are invalid", {
    issues: [{ field, message }] satisfies ValidationIssue[],
  });
}
