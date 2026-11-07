// "Sara Khan" -> "SK", "ali.test@cuiatd.edu.pk" -> "A". Used for the avatar circle.
export function initials(displayName: string | null | undefined, email: string): string {
  const source = displayName?.trim() || email.split('@')[0] || '?'
  const words = source.split(/[\s._-]+/).filter(Boolean)
  const letters = displayName?.trim() ? words.slice(0, 2).map((w) => [...w][0]) : [[...source][0]]
  return letters.join('').toUpperCase()
}
