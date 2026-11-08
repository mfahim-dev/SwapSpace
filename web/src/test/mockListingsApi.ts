import { vi } from 'vitest'

// Shared vi.mock factory for '../../api/listings': network calls are fakes, pure helpers
// (labelFor) stay real. Each test file sets the fakes' return values.
export async function listingsApiMock(importOriginal: () => Promise<typeof import('../api/listings')>) {
  return {
    ...(await importOriginal()),
    loadListingMeta: vi.fn(),
    createListing: vi.fn(),
    getListing: vi.fn(),
    updateListing: vi.fn(),
    archiveListing: vi.fn(),
    getMyListings: vi.fn(),
  }
}
