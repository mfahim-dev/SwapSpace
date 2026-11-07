// How an email is SHOWN. The API stores emails in lowercase on purpose: addresses aren't
// case-sensitive, and one stored form stops "SP24-BCS-084@..." and "sp24-bcs-084@..."
// from becoming two accounts. For display we write COMSATS registration numbers the way
// the university does (FA22-BSE-012, SP24-BCS-084); other addresses are left as they are.
const REGISTRATION_NUMBER = /^(fa|sp)\d{2}-[a-z]{2,4}-\d{3}$/i

export function displayEmail(email: string): string {
  const at = email.lastIndexOf('@')
  if (at <= 0) return email
  const local = email.slice(0, at)
  const domain = email.slice(at + 1).toLowerCase()
  return `${REGISTRATION_NUMBER.test(local) ? local.toUpperCase() : local}@${domain}`
}

// Short name used before someone picks a display name: "SP24-BCS-084" or "ali.khan".
export function emailName(email: string): string {
  return displayEmail(email).split('@')[0] ?? email
}
