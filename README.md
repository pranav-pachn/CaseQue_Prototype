# CaseCue

Voice-first case intake copilot for Indian helpline operators, labour-rights caseworkers, and legal-aid staff.

## Stack

- Next.js App Router + TypeScript strict mode + Tailwind CSS
- SQLite + Drizzle ORM (`better-sqlite3`)
- Zod validation
- Sarvam Saaras v4 STT (`POST https://api.sarvam.ai/speech-to-text`, `transcribe` & `codemix` modes, 25s UI recording cap)
- Structured LLM extraction (`gemini-2.5-flash` / `gpt-4o-mini`) + mock provider + deterministic rule fallback
- Deterministic domain intelligence (`src/core/`)
- Vitest + Playwright
- Docker + Docker Compose (`node:22-slim`)

## Quick Start (Local, Works Without API Keys)

```bash
npm install
cp .env.example .env
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.

Optional server-side environment variables in `.env`:
- `SARVAM_API_KEY`: Enables real Sarvam Saaras v4 server-side STT. Without it, the UI enters fallback mode and manual transcript entry remains available.
- `GEMINI_API_KEY` or `OPENAI_API_KEY`: Enables real structured LLM extraction. Without them (or if the provider fails/times out), extraction falls back to the deterministic rule extractor.
- `LLM_PROVIDER`: Optional override (`gemini`, `openai`, or `mock`).

## Database & Migrations

SQLite defaults to `./data/casecue.db` (configurable via `CASEQUE_DB_PATH`).

- Generate Drizzle migrations from [schema.ts](src/db/schema.ts):
  ```bash
  npm run db:generate
  ```
- Push schema directly to SQLite:
  ```bash
  npm run db:push
  ```
- Seed the 3 synthetic demo cases (idempotent):
  ```bash
  npm run db:seed
  ```

## Docker (One-Command Startup)

```bash
docker compose up --build
```

- Exposes `http://localhost:3000`
- Persists SQLite data in the `casecue_data` Docker volume (`/app/data/casecue.db`)
- Auto-seeds the 3 synthetic demo cases on boot (`CASEQUE_AUTO_SEED=true`)
- Health check endpoint: `GET /api/health`

## Verification Commands

```bash
npm run typecheck
npm test
npm run test:e2e
npm run build
```
