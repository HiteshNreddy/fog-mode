# Fog Mode

A risk-aware two-train connection assistant built for **WeMakeDevs × AWS Winter Hacks**.

Fog Mode helps travellers evaluate whether they can make a two-leg rail connection, explains uncertainty introduced by stale telemetry, recommends the next feasible service from a timetable fixture, and supports duplicate-prevented email alerts.

> **Data Transparency:** All simulated rail feeds explicitly identify themselves as `DEMO_SIMULATED` across API responses, alerts, and the user interface.

## Workspace Structure

- `shared/` (`@fog-mode/shared`): Strongly typed API and domain contracts shared by backend and frontend.
- `backend/` (`@fog-mode/backend`): Risk evaluation core (AWS-free), simulated data provider, Lambda handlers, and local dev server.
- `frontend/` (`@fog-mode/frontend`): React, Vite, and TypeScript mobile-first web client.
- `docs/`: Technical documentation ([Architecture](docs/architecture.md), [Risk Model](docs/risk-model.md), [API Contract](docs/api-contract.md), [AWS Deployment](docs/aws-deployment.md)).

## Local Development

Local development does not require AWS credentials.

```bash
npm install
npm run typecheck
npm run test
npm run build
```

## Status

Milestone 1 complete (workspace configuration, shared contracts, and technical documentation).
