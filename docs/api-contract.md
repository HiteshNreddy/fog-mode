# Fog Mode API Contract

All request and response types live in `@fog-mode/shared` (`shared/src/index.ts`) so frontend, backend handlers, and tests share a single source of truth.

## Data Transparency Requirement

Every feed-backed response includes a `dataSource` block:

```json
{
  "mode": "DEMO_SIMULATED",
  "label": "Simulated Rail Telemetry",
  "fetchedAt": "2026-12-17T13:50:00.000Z",
  "feedAgeSeconds": 240,
  "isStale": true
}
```

- `mode` MUST be `"DEMO_SIMULATED"` whenever simulated fixtures or delay injectors are used.

## Planned Endpoints

### `GET /health`
Returns service status, active data mode (`DEMO_SIMULATED`), and server timestamp.

### `GET /scenarios`
Returns preset two-leg journeys (e.g., `SAFE`, stale-feed `AT_RISK`, and `MISSED`) plus available stations/corridors for quick demonstration.

### `POST /evaluate`
Evaluates a two-leg connection.

- **Request:** `EvaluateJourneyRequest` (`leg1`, `leg2`, `minTransferMinutes`, optional `scenarioId` or simulated `feedAgeSeconds` override).
- **Response:** `EvaluateJourneyResponse`:
  - `state`: `"SAFE" | "AT_RISK" | "MISSED"`
  - `margins`: `{ scheduledMinutes, nominalMinutes, pessimisticMinutes, uncertaintyMinutes, minTransferMinutes, safetyBufferMinutes }`
  - `reasons`: `RiskReason[]` (human-readable explanations)
  - `nextFeasibleService`: `NextServiceRecommendation | null`
  - `dataSource`: `DataSourceMetadata`

### `POST /alerts/subscribe`
Registers an email alert watch for a two-leg journey.

- **Request:** `SubscribeAlertRequest` (`email`, `journey`, `minTransferMinutes`).
- **Response:** `SubscribeAlertResponse` (`watchId`, `dedupeKey`, `status`, `initialState`, `alertDispatched`, `dataSource`).
- Duplicate alerts for the same journey, service date, Leg 2 service, and risk state are suppressed idempotently.
