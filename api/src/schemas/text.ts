// Shared text rules for user-written fields.

// Control characters other than tab and newline (e.g. NUL, backspace, escape codes).
export const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F]/;

// Windows (\r\n) and old Mac (\r) line endings -> \n, so length limits count the same
// on every device.
export function normaliseLineEndings(value: string): string {
  return value.replace(/\r\n?/g, "\n");
}

// "Sara    K." -> "Sara K." (also turns tabs/newlines into single spaces).
export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ");
}
