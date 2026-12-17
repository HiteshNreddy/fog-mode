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

- `mode` MUST be `"DEMO_SIMULATED"` whenever simulated feeds or fixtures are used.

## Implemented Backend Endpoints (Milestone 3)

### `GET /health`
Returns service health (`status: "ok"`), active data mode (`DEMO_SIMULATED`), and ISO timestamp.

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
Executes the monitor handler across all active trips, recalculating risk and recording any new state-transition alerts idempotently (`200 OK`, `MonitorRunResult`).

## Error Format

All errors return consistent JSON (`ApiErrorResponse`) with appropriate HTTP status codes (`400`, `404`, `405`, `500`):

```json
{
  "error": {
    "code": "INVALID_INPUT",
    "message": "delayMin must be a finite number >= 0."
  }
}
```
