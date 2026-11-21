// Our own ports, so the test never reuses (or fights with) your normal `npm run dev` servers,
// which would have the wrong settings.
export const API_PORT = 4100
export const WEB_PORT = 5199
export const API_ORIGIN = `http://localhost:${API_PORT}`
export const WEB_ORIGIN = `http://localhost:${WEB_PORT}`
