# Fog Mode AWS Deployment & Infrastructure Guide

This document describes the AWS SAM serverless deployment architecture for **Fog Mode** in `ap-south-1` (`Mumbai`).

> **Data Transparency (`DEMO_SIMULATED`):** Deployed AWS resources persist demo trips/alerts and publish SNS email notifications, while all railway telemetry, timetables, and forecasts remain strictly `DEMO_SIMULATED`. Never represent outputs as live railway operations.

---

## 1. Architecture Summary (`template.yaml`)

- **API Gateway HTTP API (`FogModeHttpApi`):** Regional HTTP API v2 exposing `/health`, `/scenarios`, `/trips`, `/trips/{tripId}`, `/trips/{tripId}/simulate`, and `/monitor/run`, with strict CORS and structured access logging.
- **API Lambda (`FogModeApiFunction`):** `nodejs22.x` ESM Lambda bundled via `esbuild`, reusing the shared route dispatcher (`createHttpDispatcher`) with DynamoDB/SNS adapters wired via `createRuntimeContainer`.
- **Monitor Lambda (`FogModeMonitorFunction`):** Scheduled `nodejs22.x` ESM Lambda triggered by EventBridge (`FogModeMonitorFunctionScheduledMonitor`) every `MonitorScheduleExpression` (`rate(5 minutes)` default). Automatically archives expired demo journeys (`now > leg2.scheduledTime + 60 min`) so past fixtures do not trigger misleading stale-data alerts.
- **DynamoDB Trips Table (`FogModeTripsTable`):** Partition key `tripId`, sparse GSI `ActiveTripsIndex` (`activePartition`, `updatedAt`) for scan-free active monitoring, SSE enabled, PITR enabled, and `Retain` deletion policy. Optimistic concurrency uses `ConditionExpression: "attribute_exists(tripId) AND stateEpoch = :expectedStateEpoch"` (plus `updatedAt`).
- **DynamoDB Alerts Table (`FogModeAlertsTable`):** Partition key `idempotencyKey` enforcing atomic conditional deduplication (`attribute_not_exists(idempotencyKey)`), GSI `TripAlertsByTripIndex` (`tripId`, `createdAt`) for ordered trip history, SSE enabled, PITR enabled, and `Retain` deletion policy.
- **SNS Topic (`FogModeAlertsTopic` + `FogModeAlertsTopicPolicy`):** TLS-enforced SNS topic delivering `[DEMO_SIMULATED]` alert transitions with optional email subscription parameter (`AlertEmailSubscriber`).
- **CloudWatch Log Groups:** Explicit 14-day retention log groups for `/aws/lambda/fog-mode-<env>-api`, `/aws/lambda/fog-mode-<env>-monitor`, and vended HTTP API access logs at `/aws/vendedlogs/apigateway/fog-mode-<env>`.
- **Dedicated Least-Privilege Roles (`FogModeApiRole`, `FogModeMonitorRole`):** Scoped per-function log stream writes, table/index DynamoDB CRUD/`Query` (no `Scan`), `sns:Publish` on `FogModeAlertsTopic`, `aws:SourceAccount` trust condition, and optional `PermissionsBoundaryPolicyName` parameter (defaults to `""` so un-bounded sandbox deployments do not fail; pass `PermissionsBoundaryPolicyName=fog-mode-role-boundary` if an administrator enforces a boundary).

---

## 2. Deployment Artifact Security (`ap-south-1`)

SAM packaging artifacts target the pre-created S3 bucket `<your-deployment-bucket>` with:
- Public Access Block enabled (`BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets` all `true`)
- Default server-side encryption (`AES256`)

---

## 3. Pre-Deployment Prerequisites

1. Build all workspace packages (`@fog-mode/shared`, `@fog-mode/backend`, `@fog-mode/frontend`):
   ```bash
   npm install
   npm run typecheck
   npm run test
   npm run build
   ```
2. *(Optional Governance Boundary)* `template.yaml` defaults `PermissionsBoundaryPolicyName` to `""` so deployments succeed safely when no custom boundary policy is pre-created. If your IAM administrator mandates a permissions boundary on `fog-mode-deployers`, they must first create/approve `arn:aws:iam::<ACCOUNT_ID>:policy/fog-mode-role-boundary`, and you must deploy with `PermissionsBoundaryPolicyName=fog-mode-role-boundary`.

---

## 4. Validate, Build, and Deploy Commands (Run Only When Ready to Deploy)

```bash
# 2. Validate SAM template and CloudFormation lint rules
sam validate --lint

# 3. Package pre-bundled Lambda ESM artifacts (created by `npm run build`)
sam build

# 3. Preview change set & deploy (uses samconfig.toml for ap-south-1 and private S3 bucket)
sam deploy

# Optional: multi-origin CORS allowlist (Amplify + local Vite dev), boundary, and SNS email recipient
sam deploy --parameter-overrides \
  EnvironmentName=dev \
  AllowedCorsOrigin="https://<your-amplify-domain>,http://localhost:5173" \
  AlertEmailSubscriber="your-email@example.com"
```

---

## 5. Connecting Frontend (AWS Amplify or Local Vite)

After `sam deploy` completes, read the `HttpApiEndpoint` stack output (`https://<api-id>.execute-api.ap-south-1.amazonaws.com`) and configure `VITE_API_BASE_URL` during frontend build:

```bash
VITE_API_BASE_URL=https://<api-id>.execute-api.ap-south-1.amazonaws.com npm run build -w @fog-mode/frontend
```

Local development without `VITE_API_BASE_URL` continues proxying `/api` to `http://127.0.0.1:3001` cleanly using in-memory repositories with zero AWS credentials required.

---

## 6. Security Limitations

> **WARNING — Hackathon Demo Scope Only:** Do not use this deployment configuration in production or submit real personal data.

- **No Authentication or Authorization:** The current API Gateway HTTP API routes (`/health`, `/scenarios`, `/trips`, `/trips/{tripId}`, `/trips/{tripId}/simulate`, `/monitor/run`) are publicly accessible with no authentication or authorization controls.
- **Defense-in-Depth Throttling (Not Authentication):**
  - API Gateway applies conservative stage throttling (`DefaultRouteSettings`: burst `20` / rate `10`) and stricter per-route throttling on `POST /monitor/run` (burst `2` / rate `1`).
  - The API router applies a configurable warm-container cooldown on `POST /monitor/run` (`MONITOR_RUN_COOLDOWN_SECONDS`, default `10`; `0` disables caching) that returns the previous `MonitorRunResult` within the cooldown window.
  - `ENABLE_PUBLIC_MONITOR_RUN` (SAM parameter `EnablePublicMonitorRun`, default `"true"` to keep the demo "Run Monitor Sweep" button working) can be set to `"false"` so `POST /monitor/run` returns `404 NOT_FOUND`. Production deployments should set `EnablePublicMonitorRun=false` and rely on the EventBridge schedule only.
  - These controls reduce abuse and cost; they are **NOT** authentication or authorization.
- **CORS Is Not Authentication:** Configured `AllowedCorsOrigin` headers only instruct compliant web browsers which frontend origins may read responses; CORS does not block or authenticate direct API requests from CLI tools, scripts, or servers.
- **Simulated Hackathon Demonstration Only:** This configuration is intended strictly for the simulated (`DEMO_SIMULATED`) WeMakeDevs × AWS Winter Hacks demonstration environment.
- **Do Not Submit Real Passenger or Sensitive Personal Data:** Never enter real passenger identities, live travel itineraries, real contact email addresses beyond explicit opt-in demo testing, or sensitive/confidential data.
- **Production Requirements:** Moving beyond hackathon demonstration scope requires adding proper API authentication and authorization (for example, Cognito JWT / IAM authorizers), per-caller access scoping, and request rate limiting/throttling.
