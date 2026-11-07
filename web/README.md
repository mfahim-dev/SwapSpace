# SwapSpace Website

React + Vite + TypeScript. A thin client: it displays data and calls the API. All business rules live in `../api`.

## Setup

```bash
cd web
npm install
npm run dev      # http://localhost:5173
```

The API must be running too (`cd api && npm run dev`). The website calls `http://localhost:4000` by default; override it with `VITE_API_ORIGIN` in `.env.local` (see `.env.example`).

`VITE_` variables are bundled into the website and visible to anyone. Never put secrets in them.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with instant reload |
| `npm test` | Component tests (Vitest + Testing Library) |
| `npm run lint` | Lint with oxlint |
| `npm run typecheck` | Type-check |
| `npm run build` | Production build into `dist/` |

## Structure

```
src/
  main.tsx              mounts React into index.html
  App.tsx               page layout
  config.ts             API address
  api/client.ts         apiFetch(): every API call goes through here; errors become ApiError
  api/health.ts         typed call for GET /health
  components/           UI pieces (+ their tests next to them)
  styles/tokens.css     design tokens: colours, spacing, type
  index.css             global styles
  test/setup.ts         test setup
```
