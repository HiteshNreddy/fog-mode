# Fog Mode — AWS End-to-End Verification Guide

> **Notice:** All telemetry, trips, delays, and alert notifications verified by this procedure are **simulated demonstration fixtures (`DEMO_SIMULATED`)** and do not represent live railway operations.

This guide documents how to run [scripts/aws-e2e-acceptance.ps1](../scripts/aws-e2e-acceptance.ps1) to verify the deployed `ap-south-1` serverless backend through its public API Gateway HTTP API and verify persistence in DynamoDB without hardcoding credentials or modifying AWS resources.

---

## 1. Prerequisites

- **PowerShell:** Windows PowerShell 5.1 (`powershell.exe`) or PowerShell 7+ (`pwsh`).
- **AWS CLI v2:** Installed on `PATH` (or under `%LOCALAPPDATA%\Programs\Amazon\AWSCLIV2\aws.exe` / `C:\Program Files\Amazon\AWSCLIV2\aws.exe`) and authenticated via ambient AWS CLI profile/SSO/environment. **Never pass or commit raw access keys in scripts.**
- **Required read permissions for the active AWS identity:**
  - `sts:GetCallerIdentity`
  - `dynamodb:GetItem` on `fog-mode-dev-trips`
  - `dynamodb:Query` on `fog-mode-dev-alerts/index/TripAlertsByTripIndex`
- **Network reachability:** Outbound HTTPS to the deployed HTTP API endpoint (`https://ang1236qo1.execute-api.ap-south-1.amazonaws.com`) and AWS `ap-south-1`.

---

## 2. Execution

From the `fog-mode` repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\aws-e2e-acceptance.ps1
```

Optional parameters allow targeting another deployed environment without editing the script:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\aws-e2e-acceptance.ps1 `
  -ApiBaseUrl "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com" `
  -Region "ap-south-1" `
  -TripsTableName "fog-mode-dev-trips" `
  -AlertsTableName "fog-mode-dev-alerts" `
  -AlertsTripIndexName "TripAlertsByTripIndex"
```

Every execution generates a unique `runId` (`e2e-<utcTimestamp>-<hex>`) and receives a unique backend-assigned `tripId` (`trp_<hex>`), making reruns safe and additive without deleting existing DynamoDB items.

---

## 3. Expected Verification Sequence & Results

The script runs 16 fail-fast checks (`$ErrorActionPreference = "Stop"`) and exits non-zero on the first HTTP or assertion failure (extracting HTTP status codes and response bodies safely across both Windows PowerShell 5.1 `HttpWebResponse` and PowerShell 7+ `HttpResponseMessage`):

1. **AWS Identity:** Confirms an active AWS session via `aws sts get-caller-identity`.
2. **`GET /health`:** Expects HTTP `200`, `status: "ok"`, `service: "fog-mode-backend"`, `dataMode: "DEMO_SIMULATED"`.
3. **`GET /scenarios`:** Expects HTTP `200`, `dataSource.mode: "DEMO_SIMULATED"`, and presence of the baseline `clear-morning` preset.
4. **`POST /trips` (Initial `SAFE`):** Creates a two-leg journey matching the `clear-morning` margin structure (`userBufferMin: 4`, same-platform `"2"` -> `transferNeededMin: 7`, initial delay `2m`, slack `+11m`, worst-case slack `+9m`). Expects HTTP `201`, `state: "SAFE"`, `stateEpoch: 0`, `active: true`, and `DEMO_SIMULATED`.
5. **`GET /trips/:tripId` (Post-Create):** Confirms initial `SAFE` state and `0` alerts.
6. **`POST /trips/:tripId/simulate` (`SAFE -> AT_RISK`):** Simulates `delayMin: 12`, `feedAgeMin: 1` (`slack: +1m`, `worstCaseSlack: -1m`). Expects `AT_RISK`, `stateEpoch: 1`, and emitted alert with `transitionType: "ESCALATION_TO_AT_RISK"` and `dataSourceMode: "DEMO_SIMULATED"`.
7. **`POST /trips/:tripId/simulate` (`AT_RISK -> MISSED`):** Simulates `delayMin: 25`, `feedAgeMin: 1` (`slack: -12m`, `bestCaseSlack: -10m`). Expects `MISSED`, `stateEpoch: 2`, and emitted alert with `transitionType: "ESCALATION_TO_MISSED"`.
8. **Duplicate Alert Suppression (`MISSED`):** Repeats `{ delayMin: 25, feedAgeMin: 1 }` and verifies `alertEmitted: null` and `stateEpoch: 2`.
9. **`GET /trips/:tripId` (Post-`MISSED`):** Verifies `MISSED`, `stateEpoch: 2`, and `2` alerts.
10. **`POST /monitor/run` (x2) & Target Trip Check:** Calls `POST /monitor/run` twice and distinguishes global `evaluatedCount >= 1` (across all active non-expired trips in `fog-mode-dev-trips`) from the target journey assertion: re-fetching `GET /trips/:tripId` confirms the target trip remains `active: true`, `state: "MISSED"`, `stateEpoch: 2`, with exactly `2` alerts (zero duplicates).
11. **DynamoDB `fog-mode-dev-trips` (Pre-Recovery):** Runs `aws dynamodb get-item --consistent-read` and confirms `active = true`, `stateEpoch = 2`, `currentDelayMin = 25`, `assessment.state = MISSED`, and `DEMO_SIMULATED`.
12. **DynamoDB `fog-mode-dev-alerts` (Pre-Recovery):** Queries GSI `TripAlertsByTripIndex` by `tripId` (no table scan) and confirms `2` unique alert items (`ESCALATION_TO_AT_RISK`, `ESCALATION_TO_MISSED`), `dataSourceMode = DEMO_SIMULATED`, and notification status (`PUBLISHED_SNS`).
13. **`POST /trips/:tripId/simulate` (`MISSED -> SAFE` Recovery):** Simulates `delayMin: 2`, `feedAgeMin: 1` (`slack: +11m`, `worstCaseSlack: +9m`). Expects `SAFE`, `stateEpoch: 3` (incremented once from `2`), and emitted recovery alert with `transitionType: "RECOVERY_TO_SAFE"`, `previousState: "MISSED"`, `currentState: "SAFE"`, and `dataSourceMode: "DEMO_SIMULATED"`.
14. **Duplicate Alert Suppression (`SAFE` Recovery):** Repeats `{ delayMin: 2, feedAgeMin: 1 }` and verifies `alertEmitted: null` and `stateEpoch: 3`.
15. **`GET /trips/:tripId` (Post-Recovery) & DynamoDB `fog-mode-dev-trips` Recheck:** Verifies via API and `get-item --consistent-read` that the target trip is persisted as `active: true`, `stateEpoch: 3`, `currentDelayMin: 2`, `state: "SAFE"`, and `DEMO_SIMULATED`.
16. **DynamoDB `fog-mode-dev-alerts` Recheck (Post-Recovery):** Queries GSI `TripAlertsByTripIndex` by `tripId` and confirms `3` unique alert items matching all three `idempotencyKey` values (`ESCALATION_TO_AT_RISK`, `ESCALATION_TO_MISSED`, `RECOVERY_TO_SAFE`), with `dataSourceMode = DEMO_SIMULATED`.

---

## 4. Limitations

- **Relative UTC Timestamps vs Static Scenario Dates:** Built-in `GET /scenarios` presets use fixed `2026-12-17` fixtures. Because `POST /monitor/run` evaluates against the Lambda UTC wall clock and automatically archives trips past `leg2.scheduledTime + 60 min`, the script schedules the test trip dynamically (`now + 30m` arrival / `now + 50m` departure, `lastUpdateAt = now - 1m`) so `/monitor/run` actively evaluates rather than archiving it.
- **Global vs Per-Trip Monitor Counts:** `POST /monitor/run` returns global counts (`evaluatedCount`, `transitionsDetected`, `alertsRecorded`) across all active non-expired trips in `fog-mode-dev-trips` (including active trips left by prior non-destructive E2E runs until they pass `leg2.scheduledTime + 60 min`). Per-trip idempotency is therefore verified specifically against the run's `tripId`.
- **Onward Service Lookup (`nextFeasibleService`):** Because `DEMO_TIMETABLE` only contains `2026-12-17` fixture departures, a trip scheduled dynamically on a later UTC date correctly reports `nextFeasibleService: null` upon `MISSED` instead of inventing unscheduled rail services.
- **Email Inbox Receipt:** The script verifies that DynamoDB persists the SNS dispatch status (`PUBLISHED_SNS`) recorded by the API Lambda. End-to-end email inbox delivery additionally requires a confirmed SNS email subscription (`AlertEmailSubscriber`).
- **On-Demand `/monitor/run` vs Scheduled EventBridge Rule:** The test exercises the monitor handler via `POST /monitor/run` rather than waiting up to 5 minutes for the EventBridge rule `fog-mode-dev-monitor-schedule`.
- **Non-Destructive Retries:** Each run adds 1 trip item and 3 alert items to DynamoDB to avoid deleting existing data.
