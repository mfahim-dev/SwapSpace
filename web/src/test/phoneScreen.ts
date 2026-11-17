import { vi } from 'vitest'

// Pretends the window is a phone (PHONE_QUERY and every other max-width query match).
// Call in a test, and vi.unstubAllGlobals() afterwards.
export function stubPhoneScreen() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}
