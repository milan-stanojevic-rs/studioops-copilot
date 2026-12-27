# StudioOps Copilot

Internal release readiness app for studio, localization and launch operations teams.

React 19, Vite, Fastify, Prisma 7, PostgreSQL, Zod, Anthropic SDK.

## What it does

- **Dashboard:** readiness, open blockers and AI pass rate, plus a runway that places each title by launch date against the blocking rules
- **Brief intake:** turns free text into structured fields, checks them with Zod and a rule engine, then waits for a person to edit, approve or reject
- **Title page:** resolve blockers with one click, edit release details, see the full history
- **Copilot:** answers from live database queries, and checks every title ID it mentions
- **Audit log:** every change with actor, time and before/after values. Database triggers reject updates and deletions

The "Acting as" menu sets the name used in the audit log. It is attribution for the demo, not authentication.

"Reset demo" deletes everything and reloads the samples. The button and its endpoint exist only when `ALLOW_DEMO_RESET=true`.

AI requests are limited per visitor per minute, and live Claude requests also per day for all visitors together.

## Run locally

Needs Node 22.22+ and Docker.

```bash
cp .env.example .env
npm install &&
npm run db:generate &&
npm run db:up &&
npm run db:migrate &&
npm run db:seed &&
npm run dev
```

Web: http://localhost:5173. API: http://localhost:4000/api/health.

Postgres is published on port 5455. If that port is taken, change it in both `docker-compose.yml` and `.env`.

## AI modes

| Mode | When | Extraction | Copilot |
| --- | --- | --- | --- |
| `LIVE` | `ANTHROPIC_API_KEY` is set | Claude with structured outputs | Claude with database tools |
| `DEMO` | No key | Keyword parser | Rule-based answers from the database |

Both modes share the same validation, rule engine, persistence and event stream. A failed live call is recorded as an error and never replaced with demo output. `ANTHROPIC_MODEL` selects the model.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts Postgres if it is stopped, then the API and web app |
| `npm run start:container` | Builds and runs the production image at http://localhost:8080 |
| `npm run build` | Builds the API and web app |
| `npm test` | Unit tests |
| `npm run typecheck` | Typechecks every workspace |
| `npm run db:seed` | Seeds an empty database, otherwise does nothing |
| `npm run db:reset` | Wipes all data and reseeds with fresh dates |

## Layout

- `apps/api`: Fastify API, Prisma schema, rule engine (`src/domain/readiness.ts`)
- `apps/api/src/ai`: extraction pipeline, copilot and their demo versions
- `apps/web`: React app
- `packages/shared`: Zod schemas and types used by both
- `docs/api.md`: API contract
- `docs/deploy.md`: Railway setup

## Readiness rules

| Condition | Result |
| --- | --- |
| Open legal blocker | `BLOCKED` |
| High-severity localization gap, launch within 30 days | `BLOCKED` |
| Any other high-severity blocker, launch within 14 days | `BLOCKED` |
| Other open localization or medium and high blockers | `NEEDS_REVIEW` |
| Missing date, rating, markets or locales, or launch date passed | `NEEDS_REVIEW` |
| None of the above | `READY` |

Readiness depends on today's date, so it is computed on read and never stored on a title.
