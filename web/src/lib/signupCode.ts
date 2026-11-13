// Sign-up is confirmed with a 6-digit code from the email (not a link): university
// mail scanners can "click" one-time links before the student does, and a code also
// works when the email is read on another device. The length is set in Supabase
// (Authentication -> Sign In / Providers -> Email -> Email OTP Length) and must match.
export const SIGNUP_CODE_LENGTH = 6

// People paste codes as "123 456" or "123-456"; keep the digits only.
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, SIGNUP_CODE_LENGTH)
}
