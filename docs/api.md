# API contract

Schemas named here live in `packages/shared/src`. All paths start with `/api`. Writes accept an `x-operator` header, which sets the audit actor (default `demo.operator`). It is attribution, not authentication.

| Method and path | Request | Response |
| --- | --- | --- |
| `GET /health` | none | `200` or `503` `HealthResponse` |
| `GET /titles` | query `ListTitlesQuery` | `200 ListTitlesResponse` |
| `GET /titles/:id` | none | `200 TitleDetail` |
| `POST /titles` | `CreateTitleInput` | `201 TitleDetail` |
| `PATCH /titles/:id` | `UpdateTitleInput` | `200 TitleDetail` |
| `DELETE /titles/:id` | none | `204` (archives the title) |
| `POST /extractions` | `CreateExtractionInput` | `201 ExtractionRun` |
| `GET /extractions` | query `ListExtractionsQuery` | `200 ListExtractionsResponse` |
| `GET /extractions/:id` | none | `200 ExtractionRun` |
| `POST /copilot/stream` | `CopilotRequest` | `200 text/event-stream` of `CopilotEvent` |
| `PATCH /extractions/:id` | `EditExtractionInput` | `200 ExtractionRun` |
| `POST /extractions/:id/approve` | none | `201 TitleDetail` |
| `POST /extractions/:id/reject` | `RejectExtractionInput` | `200 ExtractionRun` |
| `POST /blockers/:id/resolve` | `ResolveBlockerInput` | `200 TitleDetail` |
| `GET /audit` | query `ListAuditQuery` | `200 ListAuditResponse` |
| `GET /metrics` | none | `200 DashboardMetrics` |
| `POST /demo/reset` | none | `200 ResetDemoResponse` (only when `ALLOW_DEMO_RESET=true`) |

Approving, rejecting or editing a run that is not `PENDING_REVIEW`, or resolving a resolved blocker, returns `409`.

## Limits

`POST /extractions` and `POST /copilot/stream` share a limit per visitor, and in live mode a daily limit for everyone. `POST /demo/reset` has a 15 second cooldown. Over a limit, the response is `429` with the code `RATE_LIMITED` and a `Retry-After` header in seconds.

## Errors

Every error uses `ApiError`. If PostgreSQL cannot be reached, the status is `503` and the code is `DATABASE_UNAVAILABLE`.

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed", "issues": [{ "path": "market", "message": "Use an ISO 3166 code such as PL" }] } }
```

## Copilot stream

The client uses `fetch` and reads the body, because `EventSource` cannot send a POST body.

```
event: meta
data: {"mode":"LIVE"}

event: tool
data: {"name":"search_titles","input":{"readiness":["BLOCKED"]}}

event: delta
data: {"text":"TTL-1001 is blocked: "}

event: citations
data: {"items":[{"titleId":"TTL-1001","title":"The Salt Cartographer","readiness":"BLOCKED","blockers":[{"id":"...","category":"LOCALIZATION","severity":"HIGH","description":"pl-PL: subtitles in progress, dub missing"}]}],"unverifiedIds":[]}

event: done
data: {"stopReason":"end_turn"}
```

`error` replaces `done` if the stream fails after it has started.

`tool` shows which database lookup is running. `citations` is built by the server: it looks up every title ID in the answer and lists the ones that do not exist in `unverifiedIds`.

## Extraction runs

`POST /extractions` always returns `201`, because failed runs are stored too. Check `status`:

- `PENDING_REVIEW`: the output passed validation. `readiness` and `flags` come from the rule engine.
- `FAILED` with `validationErrors`: the output was still invalid after one retry (live mode) or on the first try (demo mode).
- `FAILED` with `error`: the AI call itself failed, for example on a rejected key, a rate limit or a refusal.
