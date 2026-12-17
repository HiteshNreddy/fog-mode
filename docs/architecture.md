# Fog Mode Architecture

## Overview

Fog Mode is organized as an npm workspaces monorepo with strict TypeScript contracts shared across the frontend and backend.

```mermaid
flowchart LR
  UI["React + Vite Frontend\n(AWS Amplify)"] -->|HTTP JSON| API["Local HTTP Server / API Gateway"]
  API --> Trips["TripService\n(POST /trips, GET /trips/:id, /simulate)"]
  Trips --> Core["Pure Risk Engine\n(Zero AWS SDK deps)"]
  Trips --> Feed["SimulatedFeedProvider\n(mode: DEMO_SIMULATED)"]
  Trips --> Alert["AlertEngine"]
  EB["Monitor Handler\n(Local / EventBridge)"] --> TripRepo["TripRepository\n(In-Memory / DynamoDB)"]
  EB --> Feed
  EB --> Core
  EB --> Alert
  Alert --> AlertRepo["AlertRepository\n(Idempotent Deduplication)"]
  Alert --> Notif["NotificationAdapter\n(Local Recorder / SNS)"]
```

## Design Boundaries

1. **Shared Contracts (`@fog-mode/shared`):**
   - Single source of truth for `JourneyInput`, `RiskState`, `DataSourceMetadata`, `TripRecord`, `AlertEventRecord`, and HTTP request/response types.

2. **AWS-Independent Risk Core (`backend/src/core/`):**
   - Pure TypeScript functions with zero imports from `@aws-sdk/*` or `aws-lambda` and no `Date.now()` calls.
   - Deterministic evaluation of transfer margin, delay uncertainty from stale feeds, and next feasible service selection.

3. **Explicit Simulated Telemetry (`backend/src/providers/`):**
   - `SimulatedFeedProvider` supports deterministic per-trip delay/freshness overrides and tags every response `mode: "DEMO_SIMULATED"`.

4. **Repository & Notification Abstractions (`backend/src/repositories/`, `backend/src/providers/`):**
   - `TripRepository`, `AlertRepository`, and `NotificationAdapter` decouple business services from storage and delivery mechanisms.
   - Local development runs cleanly without AWS credentials using in-memory adapters and `localServer.ts`.
   - DynamoDB and SNS adapters can replace the in-memory adapters in later milestones without changing `TripService`, `AlertEngine`, or `MonitorHandler`.

## Alert Deduplication & Idempotency Design

Alert emission is driven strictly by **state transitions** and **idempotency keys**:

- **Meaningful Transitions:**
  - `SAFE -> AT_RISK` (`ESCALATION_TO_AT_RISK`)
  - `AT_RISK -> MISSED` or `SAFE -> MISSED` (`ESCALATION_TO_MISSED`)
  - `AT_RISK -> SAFE` or `MISSED -> SAFE` (`RECOVERY_TO_SAFE`)
  - `MISSED -> AT_RISK` (`RECOVERY_TO_AT_RISK`)
  - Unchanged states (`SAFE -> SAFE`, `AT_RISK -> AT_RISK`, `MISSED -> MISSED`) emit **zero alerts**.
- **Idempotency Key:**
  - Computed from the trip identity, current state epoch, and exact state transition:
    `trip:${tripId}:epoch:${stateEpoch}:${previousState}->${currentState}`
  - Concurrent evaluations observing the same `(tripId, stateEpoch, previousState)` compute the identical `idempotencyKey`.
  - `InMemoryAlertRepository.recordTransitionIfNew(...)` performs a synchronous check-and-insert (no `await` between lookup and write), which guarantees atomicity **only within a single Node.js process**.
  - For multi-process or Lambda deployments, the future DynamoDB adapter **must** use a conditional write (`PutItem` with `ConditionExpression: "attribute_not_exists(idempotencyKey)"`) for distributed deduplication.
  - When `TripRepository` persists the transition, `stateEpoch` increments, preventing repeated monitor ticks from re-triggering while allowing genuine future transitions (e.g., recovery followed by a later escalation) to notify once each.
- **Honest Local Notification Status:**
  - `LocalNotificationAdapter` records alert events with `notificationStatus: "RECORDED_LOCAL"` and explicitly notes that email delivery is not performed locally.
