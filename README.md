<div align="center">

# StudioOps Copilot

**Release readiness for series, films and games.<br>AI reads the brief, rules check it, people approve it.**

[![CI](https://img.shields.io/github/actions/workflow/status/milan-stanojevic-rs/studioops-copilot/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/milan-stanojevic-rs/studioops-copilot/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Fastify](https://img.shields.io/badge/Fastify-000000?logo=fastify&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

### [Open the live demo](https://studioops-copilot-production.up.railway.app)

No sign-up. The first load can take a few seconds while the server wakes up.

[Tour](#two-minute-tour) | [Architecture](#architecture) | [Decisions](#key-decisions) | [Limits](#demo-limits) | [Run locally](#run-locally)

</div>

![Dashboard with readiness figures and a launch runway that places each title by days until launch](docs/images/dashboard.png)

Launch teams get briefs as loose text and find out too late that a dub is missing or a license is unsigned. StudioOps Copilot turns the brief into structured data, checks it against explicit rules, and shows what blocks each launch and why.

## Two-minute tour

1. **See what is blocked.** The [dashboard](https://studioops-copilot-production.up.railway.app) places every title on a runway. The shaded zones are the actual blocking rules: 14 days for any high-severity blocker, 30 days for missing dubs or subtitles.
2. **Clear a blocker.** Open **The Salt Cartographer** and press **Resolve**. It turns from blocked to ready, and the change appears in its history.
3. **Review an AI extraction.** In **Brief intake**, choose "Series with a missing dub" and extract it. Compare the brief with the fields, change anything, then approve. A new title appears with its blockers already open.
4. **Ask the copilot.** Press **Ask copilot** and choose the Poland and Germany checklist. The title you just approved is in the answer, and every title ID is checked against the database.
5. **Start over.** **Reset demo** restores the sample data.

| Human review of an extraction                                                             | Copilot with checked citations                                                       |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| ![Original brief next to the extracted fields and the rule check](docs/images/review.png) | ![Copilot answer listing blocked titles with their reasons](docs/images/copilot.png) |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React 19 app"]
  end

  subgraph Server["One Fastify server"]
    API["REST API"]
    EX["Extraction pipeline"]
    RULES["Rule engine"]
    COP["Copilot, SSE stream"]
  end

  CLAUDE["Claude API"]
  DB[("PostgreSQL")]

  UI -->|"JSON"| API
  UI -->|"brief"| EX
  UI <-->|"question, streamed answer"| COP
  EX <-->|"structured output, one retry"| CLAUDE
  EX -->|"validated by Zod"| RULES
  RULES -->|"status and flags"| DB
  API --> RULES
  API -->|"change and audit entry in one transaction"| DB
  COP <-->|"tool calls"| CLAUDE
  COP -->|"read-only queries, citation check"| DB
```

```
apps/api          Fastify API, Prisma schema, rule engine, AI pipeline
apps/web          React app
packages/shared   Zod schemas and types used by both
docs              API contract and deployment guide
```

## Key decisions

| Decision                                               | Why                                                                                          | Where                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Rules decide readiness, not the model                  | The same data always gives the same status, and every status has a reason                    | [`readiness.ts`](apps/api/src/domain/readiness.ts)                              |
| Readiness is computed on read                          | It depends on today's date, so a stored status would be wrong the next morning               | [`titles.ts`](apps/api/src/services/titles.ts)                                  |
| Unconfirmed means blocked                              | Missing legal clearance or unknown dub status opens a blocker, so a gap can never look ready | [`readiness.ts`](apps/api/src/domain/readiness.ts)                              |
| Invalid AI output gets one retry with the exact errors | Most format errors are fixable. Anything still invalid is stored as failed, not hidden       | [`extraction.ts`](apps/api/src/ai/extraction.ts)                                |
| Nothing from AI becomes a title without approval       | Extraction only creates a draft for review                                                   | [`extractions.ts`](apps/api/src/services/extractions.ts)                        |
| The server verifies citations                          | Every title ID in an answer is looked up. Unknown IDs are flagged to the user                | [`copilot.ts`](apps/api/src/ai/copilot.ts)                                      |
| Row locks around reviews                               | Two people approving at once create one title. The second gets a clear conflict              | [`review.test.ts`](apps/api/test/integration/review.test.ts)                    |
| The database protects the audit log                    | Triggers reject updates and deletions, whatever the application code does                    | [`migration.sql`](apps/api/prisma/migrations/20261225143000_init/migration.sql) |

<details>
<summary><strong>Readiness rules</strong></summary>

| Condition                                                       | Result       |
| --------------------------------------------------------------- | ------------ |
| Open legal blocker                                              | Blocked      |
| High-severity localization gap, launch within 30 days           | Blocked      |
| Any other high-severity blocker, launch within 14 days          | Blocked      |
| Other open localization, medium or high blockers                | Needs review |
| Missing date, rating, markets or locales, or launch date passed | Needs review |
| None of the above                                               | Ready        |

</details>

## Demo limits

- **The public demo does not call Claude.** It uses a keyword parser and rule-based answers, so visitors cannot run up an API bill. Validation, rules, storage and streaming are the same code in both modes. Setting `ANTHROPIC_API_KEY` switches to Claude.
- **There is no login.** "Acting as" sets the name in the audit log. It is attribution, not authentication, and a real deployment would need single sign-on and roles.
- **Everyone shares the same data.** Other visitors may change it, and **Reset demo** restores it. A reset is the one action that clears the audit log.
- **Rate limits are kept in memory.** That is enough for one server. Several would need a shared store such as Redis.

## Testing

| Command                    | Covers                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm test`                 | Rule engine, schemas, retry logic, citations, rate limits, page routing and security headers     |
| `npm run test:integration` | Approvals, concurrent reviews, audit log protection and demo reset on a real PostgreSQL database |

GitHub Actions runs both on every push, plus typechecking, the build and the Docker image.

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

Open http://localhost:5173. To use Claude, set `ANTHROPIC_API_KEY` in `.env` and restart.

PostgreSQL is published on port 5455. If that port is taken, change it in `docker-compose.yml` and `.env`.

| Command                   | What it does                                                  |
| ------------------------- | ------------------------------------------------------------- |
| `npm run dev`             | Starts PostgreSQL if needed, then the API and web app         |
| `npm run start:container` | Builds and runs the production image at http://localhost:8080 |
| `npm run db:reset`        | Deletes all local data and loads the samples with fresh dates |
| `npm run typecheck`       | Typechecks every workspace                                    |

More: [API contract](docs/api.md), [deployment to Railway](docs/deploy.md).

## License

[MIT](LICENSE)
