# Fog Mode API Contract

All request and response types live in `@fog-mode/shared` (`shared/src/index.ts`) so frontend, backend handlers, and tests share a single source of truth.

## Data Transparency Requirement

Every feed-backed response includes a `dataSource` block:

```json
{
  "mode": "DEMO_SIMULATED",
  "label": "Simulated Rail Telemetry (Demo Fixture)",
  "lastUpdateAt": "2026-12-17T08:06:00.000Z",
  "fetchedAt": "2026-12-17T08:30:00.000Z",
  "dataAgeMin": 24,
  "isStale": true
}
```

- `mode` MUST be `"DEMO_SIMULATED"` whenever simulated feeds or fixtures are used (and `"LIVE"` / `"LIVE_RAILKIT"` only when an explicitly configured live adapter provides real telemetry).

## Implemented Backend Endpoints

All routes listed below are implemented in `backend/src/handlers/httpRouter.ts` and served by both `localServer.ts` and the API Gateway HTTP API Lambda (`apiLambda.ts`).

### `GET /health`
Returns service health (`status: "ok"`), active container data mode (`DEMO_SIMULATED` by default, or `LIVE` / `LIVE_RAILKIT` only when an optional live provider is explicitly active), and ISO timestamp.

### `GET /scenarios`
Returns the five preset two-leg journeys (`clear-morning`, `tight-connection`, `heavy-delay`, `old-observation`, `no-backup-service`) with `dataSource.mode = "DEMO_SIMULATED"`.

### `POST /trips`
Creates a tracked two-leg trip, validates all inputs and timestamps, queries the feed provider, evaluates connection risk + next feasible service, and persists the trip (`201 Created`).

- **Request:** `CreateTripRequest` (`journey`, optional `scenarioId`, optional `alertEmail`, optional `now`, optional `lastUpdateAt`)
- **Response:** `TripResponse` (`trip`, `alerts`, `dataSource`)

### `GET /trips`
Lists all active persisted trips (`200 OK`, `TripsListResponse`).

### `GET /trips/:tripId`
Retrieves a persisted trip and its recorded alert transition events (`200 OK`, or `404 TRIP_NOT_FOUND`).

### `POST /trips/:tripId/simulate`
Applies a simulated delay (and optional `feedAgeMin` or `lastUpdateAt`) to the simulated feed, recalculates risk immediately, evaluates alert state transitions, and updates the persisted trip (`200 OK`, `400` on invalid delay/input, `404` if missing).

- **Request:** `SimulateTripRequest` (`delayMin >= 0`, optional `feedAgeMin >= 0`, optional `lastUpdateAt`, optional `now`)
- **Response:** `SimulateTripResponse` (`trip`, `alertEmitted`, `deduplicated`, `dataSource`)

### `POST /monitor/run`
Executes the monitor handler across all active trips, recalculating risk and recording any new state-transition alerts idempotently (`200 OK`, `MonitorRunResult`). Reports worst-case `dataSource` freshness (oldest `lastUpdateAt`, `isStale: true` if any evaluated trip is stale).

- **Cooldown:** Returns the cached previous `MonitorRunResult` when called again within `MONITOR_RUN_COOLDOWN_SECONDS` (default `10`; `0` disables caching) per warm container.
- **Public toggle:** When `ENABLE_PUBLIC_MONITOR_RUN` is `"false"`, returns `404 NOT_FOUND`. Production deployments should set this to `"false"` and rely on the EventBridge schedule only.

## Error Format

All errors return consistent JSON (`ApiErrorResponse`) with appropriate HTTP status codes (`400`, `404`, `405`, `409`, `413`, `500`), including `409 CONCURRENT_MODIFICATION` when optimistic concurrency (`stateEpoch` / `updatedAt`) rejects a stale save (no alert is emitted when a save fails with a concurrency conflict):

```json
{
  "error": {
    "code": "INVALID_INPUT",
    "message": "delayMin must be a finite number >= 0."
  }
}
```
