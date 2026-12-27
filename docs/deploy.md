# Deploy to Railway

One service runs the `Dockerfile`, which serves the API and the web app on the same port. A second service runs PostgreSQL.

Railway no longer accepts `railway.json` for new services, so the settings below go into the dashboard.

## 1. Create the project

1. In Railway, create a new project and add **PostgreSQL**. Keep the service name `Postgres`.
2. Add a service from the GitHub repository. Leave the root directory empty. Railway finds the `Dockerfile` by itself.

The first deploy may fail because the variables are not set yet. That is fine.

## 2. Variables

Set these on the app service:

| Variable | Value | Why |
| --- | --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Private connection to the database |
| `CLIENT_IP_HEADER` | `X-Real-IP` | Counts rate limits for each visitor instead of for Railway's proxy |
| `ALLOW_DEMO_RESET` | `true` | Shows the "Reset demo" button |

Optional:

| Variable | Default | Why |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | none | Turns on live Claude. Without it the app runs in Demo Mode |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-6` | Model for extraction and the copilot |
| `AI_REQUESTS_PER_MINUTE` | `10` | AI requests per visitor |
| `AI_DAILY_LIMIT` | `200` | Live AI requests per day for all visitors together |

Do not set `PORT`. Railway provides it.

## 3. Service settings

| Setting | Value |
| --- | --- |
| Pre-deploy command | `npm run release` |
| Healthcheck path | `/api/health` |
| Start command | leave empty, the `Dockerfile` sets it |
| Replicas | 1 |

`npm run release` runs `prisma migrate deploy`, then loads the sample data if the database has no titles. Later deploys never overwrite data.

Then open **Networking** and generate a domain.

## 4. Check it

```bash
curl https://YOUR-DOMAIN/api/health
```

Expected: `{"status":"ok","database":"up","aiMode":"DEMO","canReset":true}`

## Before adding an API key

- Set a monthly spend limit in the Claude Console. The daily limit here counts requests, not money, and one copilot question can use up to 6 model calls.
- Limits are kept in memory, so a deploy or restart clears them. They also assume one replica.

## Security headers

The server sends a content security policy that only allows its own files. If you add a third-party script, font or API, extend the policy in `apps/api/src/app.ts`.

The link preview tags in `apps/web/index.html` contain the public URL. Change them if the domain changes.

## Keeping the demo fresh

Launch dates are set relative to the day the sample data is loaded. Press "Reset demo" before you share the link, otherwise titles slowly drift past their launch dates.
