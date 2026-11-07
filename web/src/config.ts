// Where the API lives. Set VITE_API_ORIGIN in .env.local to override.
export const API_ORIGIN: string = import.meta.env.VITE_API_ORIGIN ?? 'http://localhost:4000'
export const API_BASE_URL = `${API_ORIGIN}/api/v1`
