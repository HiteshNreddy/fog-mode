# Fog Mode Architecture

## Overview

Fog Mode is organized as an npm workspaces monorepo with strict TypeScript contracts shared across the frontend and backend.

```mermaid
flowchart LR
  UI["React + Vite Frontend\n(AWS Amplify)"] -->|HTTP JSON| API["API Gateway HTTP API\n(or localServer.ts)"]
  API --> Eval["Evaluate Lambda\n(GET /health, /scenarios, POST /evaluate)"]
  API --> Sub["Alerts Lambda\n(POST /alerts/subscribe)"]
  Eval --> Core["Pure Risk Engine\n(Zero AWS SDK deps)"]
  Eval --> Feed["Feed Provider\n(mode: DEMO_SIMULATED)"]
  Sub --> Store["DynamoDB\n(Watches + Dedupe Keys)"]
  EB["EventBridge Schedule"] --> Mon["Monitor Lambda"]
  Mon --> Store
  Mon --> Core
  Mon --> SNS["AWS SNS Email Alerts"]
```

## Design Boundaries

1. **Shared Contracts (`@fog-mode/shared`):**
   - Single source of truth for `JourneyInput`, `RiskState`, `DataSourceMetadata`, `RiskEvaluationResponse`, `TimetableService`, and alert payloads.
   - Prevents frontend/backend type drift.

2. **AWS-Independent Risk Core (`backend/src/core/`):**
   - Pure TypeScript functions with zero imports from `@aws-sdk/*` or `aws-lambda`.
   - Deterministic evaluation of transfer margin, delay uncertainty from stale feeds, and next feasible service selection.

3. **Explicit Simulated Telemetry (`backend/src/providers/`):**
   - All simulated feed responses carry `sourceMode: "DEMO_SIMULATED"`, `fetchedAt`, `feedAgeSeconds`, and `isStale`.

4. **Local-First Execution Without AWS Credentials:**
   - Local development uses an in-memory watch/dedupe store and a lightweight HTTP server wrapping the exact handler logic.
   - AWS SDK adapters (DynamoDB, SNS) and SAM infrastructure (`backend/template.yaml`) are cleanly isolated behind interfaces.

## Alert Deduplication & Idempotency Design

Email alert delivery is governed by **state transitions** and **idempotent deduplication keys** rather than naive periodic sends:

- **Watch Record:** Keyed by `(watchId)` and indexed by `(email, journeyKey)`, storing `lastEvaluatedState`, `lastAlertedState`, and `lastAlertedAt`.
- **Transition Rules:**
  - `SAFE -> AT_RISK` or `SAFE -> MISSED`: **Send alert.**
  - `AT_RISK -> MISSED` (escalation): **Send alert.**
  - `AT_RISK -> AT_RISK` or `MISSED -> MISSED` (unchanged state): **Suppress duplicate alert.**
  - `AT_RISK -> SAFE` (recovery): Update `lastEvaluatedState` without sending a risk escalation alert.
- **Idempotency Guard:**
  - Each alert dispatch computes a deterministic `dedupeKey = "${journeyKey}#${serviceDate}#${leg2ServiceId}#${targetState}"`.
  - In AWS, DynamoDB conditional writes (`attribute_not_exists(dedupeKey)`) guarantee that overlapping EventBridge runs or Lambda retries cannot emit duplicate SNS notifications.
