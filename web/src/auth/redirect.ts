// After login we send people back to the page they wanted (?next=/profile).
// Only allow paths on THIS site: "/profile" is fine, but "https://evil.example" or
// "//evil.example" would turn our login page into an "open redirect" for phishing.
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next) return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  return next
}

export function loginPathFor(currentPath: string): string {
  return currentPath === '/' ? '/login' : `/login?next=${encodeURIComponent(currentPath)}`
}
