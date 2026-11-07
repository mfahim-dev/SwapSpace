# SwapSpace

*Share what you know. Exchange what you need.*

A campus platform where students offer and request resources (books, notes, calculators) and skills (tutoring, programming help), then exchange them through a tracked lifecycle. Coursework project (HCI + App Development).

| Folder | What |
|---|---|
| [`api/`](api/) | Express + TypeScript REST API, Prisma, PostgreSQL (Supabase) |
| [`web/`](web/) | React + Vite + TypeScript website |
| [`docs/`](docs/) | Documentation, learning notes, HCI evidence |

## Run locally

```bash
# Terminal 1: API (needs api/.env, see api/README.md)
cd api && npm install && npm run dev     # http://localhost:4000

# Terminal 2: website
cd web && npm install && npm run dev     # http://localhost:5173
```

Open http://localhost:5173. The "System status" card should show **API: Online** and **Database: Connected**.
