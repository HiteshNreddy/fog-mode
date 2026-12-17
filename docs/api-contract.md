# Fog Mode API Contract

All request and response types live in `@fog-mode/shared` (`shared/src/index.ts`) so frontend, backend handlers, and tests share a single source of truth.

## Data Transparency Requirement

Every feed-backed response includes a `dataSource` block:

```json
{
  "mode": "DEMO_SIMULATED",
  "label": "Simulated Rail Telemetry",
  "lastUpdateAt": "2026-12-17T08:06:00.000Z",
  "fetchedAt": "2026-12-17T08:30:00.000Z",
  "dataAgeMin": 24,
  "isStale": true
}
```

- `mode` MUST be `"DEMO_SIMULATED"` whenever simulated fixtures or delay injectors are used.

## Planned Endpoints

### `GET /health`
Returns service status, active data mode (`DEMO_SIMULATED`), and server timestamp.

### `GET /scenarios`
Returns the five preset two-leg journeys (`clear-morning`, `tight-connection`, `heavy-delay`, `old-observation`, `no-backup-service`) with `dataSource.mode = "DEMO_SIMULATED"`.

### `POST /evaluate`
Evaluates a two-leg connection.

- **Request:** `EvaluateJourneyRequest` (`journey`, optional `scenarioId`, optional `lastUpdateAt`).
- **Response:** `EvaluateJourneyResponse`:
  - `state`: `"SAFE" | "AT_RISK" | "MISSED"`
  - `summary`: Human-readable verdict
  - `margins`: `RiskMarginBreakdown` (`platformRelation`, `platformBufferMin`, `userBufferMin`, `transferNeededMin`, `predictedArrival1`, `dataAgeMin`, `uncertaintyMin`, `slackMin`, `bestCaseSlackMin`, `worstCaseSlackMin`)
  - `reasons`: `RiskReason[]`
  - `nextFeasibleService`: `NextServiceRecommendation | null`
  - `dataSource`: `DataSourceMetadata`

### `POST /alerts/subscribe`
Registers an email alert watch for a two-leg journey.

- **Request:** `SubscribeAlertRequest` (`email`, `journey`, optional `scenarioId`).
- **Response:** `SubscribeAlertResponse` (`watchId`, `email`, `dedupeKey`, `initialState`, `alertDispatched`, `deduplicated`, `message`, `dataSource`).
- Duplicate alerts for the same journey, service date, Leg 2 service, and risk state are suppressed idempotently.
