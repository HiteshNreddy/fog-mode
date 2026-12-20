# Fog Mode

A risk-aware two-train connection assistant built for **WeMakeDevs × AWS Winter Hacks**.

Fog Mode tells rail passengers in plain language whether they are likely to make a connecting train, explains how old or uncertain train data affects that verdict, recommends the next feasible backup train from a timetable fixture, and sends duplicate-prevented state-transition alerts—in **English and 8 Indian languages**.

> **Data Transparency:** All shipped rail feeds, timetables, and forecasts are explicitly simulated (`DEMO_SIMULATED`). Never treat outputs as live railway operations. In the UI, the human-readable *Demo data* disclosure is always shown in the active language alongside developer tooltips (`title="DEMO_SIMULATED"`).

---

## Table of Contents

- [Key Features](#key-features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Repository Structure](#repository-structure)
- [Multi-Language Support (i18n)](#multi-language-support-i18n)
- [Local Development](#local-development)
- [Scripts & Quality Gates](#scripts--quality-gates)
- [API Overview](#api-overview)
- [Configuration & Environment Variables](#configuration--environment-variables)
- [AWS Deployment](#aws-deployment)
- [Documentation](#documentation)
- [Known Limitations](#known-limitations)

---

## Key Features

- **Pure Risk & Uncertainty Engine (`backend/src/core/`):** Evaluates transfer time needed (user buffer + platform relation buffer: same / different / unknown), incoming delay, stale-data uncertainty bands, nominal slack, and worst-case slack to classify connections as `SAFE`, `AT_RISK`, or `MISSED` with structured reason codes.
- **Next Feasible Backup Train Lookup:** Searches the timetable fixture for the earliest reachable later service on the corridor (never invents trains) and flags recommendations as tentative when data is stale.
- **Cold-Start-Safe Simulation & Rebased Demo Scenarios:** Five preset scenarios (plus custom journey creation) with `rebaseScenarioToNow` / timetable offset shifting so presets stay live relative to today, and persisted `TripRecord.simulation` state (`recordedAt`-checked) so cold/warm Monitor Lambdas stay consistent with DynamoDB.
- **Idempotent Transition Alerts:** Records state transitions idempotently first (`trip:{tripId}:epoch:{epoch}:{prev}->{curr}`), saves the updated trip with optimistic concurrency (`stateEpoch` + `updatedAt`), then dispatches notifications (local log or SNS email) with orphan-recovery support and `409 CONCURRENT_MODIFICATION` handling.
- **Real-Feed Adapter Seams (Off by Default):** `FeedProvider` cleanly separates data acquisition from risk evaluation. `SimulatedFeedProvider` (`DEMO_SIMULATED`) is the explicit default everywhere. Optional live seams (`LiveFeedProvider` via `FEED_BACKEND=live` with an injected fetcher, and `RailKitFeedProvider` via `FEED_BACKEND=railkit` + `RAILKIT_API_KEY`) are disabled unless explicitly configured and fail closed if required credentials/fetchers are missing.
- **Plain-Language UX & Route Planner:** Winter-themed React 19 UI with a two-mode route-planner/status flow (`#plan` / `#status`), station autocomplete (`StationCombobox`), route-detour guidance (`routeSuggestions`), slide-out delay simulator & alert drawer (`DemoControlsDrawer`), snowfall/panorama/loader visuals, and explicit `DEMO_SIMULATED` vs `LIVE_RAILKIT` data-mode badges.
- **9-Locale Support (Zero Runtime API Calls):** Static, typed translations for English (`en`), Hindi (`hi`), Kannada (`kn`), Tamil (`ta`), Telugu (`te`), Malayalam (`ml`), Marathi (`mr`), Bengali (`bn`), and Gujarati (`gu`), complete with key/placeholder parity checks (`407` keys).

---

## Architecture

```mermaid
flowchart LR
  UI["React 19 + Vite Frontend<br/>(Custom Typed i18n · 9 Locales)"] -->|"/api/* (local proxy)<br/>or HTTP API URL"| API["API Gateway HTTP API v2<br/>(Throttling + CORS)"]
  API --> ApiFn["API Lambda / Local HTTP Server<br/>(shared createHttpDispatcher)"]
  EB["EventBridge Schedule<br/>(rate 5 min)"] --> MonFn["Monitor Lambda<br/>(archives expired trips)"]
  ApiFn --> Svc["TripService & AlertEngine<br/>(record → CAS save → dispatch)"]
  MonFn --> Svc
  Svc --> Core["Pure Risk Engine<br/>(AWS-free)"]
  Svc --> Feed["FeedProvider Seam<br/>Simulated default | Live & RailKit opt-in"]
  Svc --> Repo["Repositories<br/>In-memory (local) | DynamoDB (AWS)"]
  Svc --> Notif["Notifier<br/>Local log | SNS Topic (email)"]
```

- **Local Mode:** Zero AWS credentials required. `createRuntimeContainer` automatically wires in-memory trip/alert repositories, `SimulatedFeedProvider`, and `LocalNotificationAdapter`.
- **Cloud Mode (AWS):** Fails closed if required DynamoDB/SNS environment variables are missing, using conditional writes (`attribute_not_exists(idempotencyKey)`, `stateEpoch` + `updatedAt` CAS) and dedicated least-privilege IAM roles.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Monorepo** | npm workspaces (`shared`, `backend`, `frontend`), Node.js `>= 22` |
| **Shared Contracts** | TypeScript (`@fog-mode/shared`) |
| **Backend** | TypeScript, Node.js ESM, `esbuild` Lambda bundling |
| **Frontend** | React 19, Vite 6, TypeScript, custom CSS design tokens (`styles/tokens.css`, `global.css`, `motion.css`) |
| **Localization (i18n)** | Custom zero-dependency typed module (`useSyncExternalStore`, `Intl.PluralRules`, `Intl.DateTimeFormat`, `Intl.NumberFormat`, Latin digits in IST) |
| **Cloud / IaC** | AWS SAM (`template.yaml`), API Gateway HTTP API v2, Lambda (`nodejs22.x`), DynamoDB, SNS, EventBridge, CloudWatch |
| **Testing** | Vitest (backend + frontend unit/SSR/workflow tests), `scripts/check-i18n.mjs` |

---

## Repository Structure

```text
Fog-Mode/
├── shared/                     # @fog-mode/shared — domain types, API DTOs, enums, constants
├── backend/
│   ├── src/
│   │   ├── core/               # Pure, AWS-free risk engine & next-feasible-service lookup
│   │   ├── data/               # Preset scenarios, timetable fixture, station code metadata, rebasing helpers
│   │   ├── adapters/           # Optional RailKitAdapter (off unless FEED_BACKEND=railkit + RAILKIT_API_KEY)
│   │   ├── providers/          # FeedProvider seam (SimulatedFeedProvider default, LiveFeedProvider, RailKitFeedProvider), SNS/local notifiers
│   │   ├── repositories/       # In-memory and DynamoDB repositories (trip CAS + alert idempotency)
│   │   ├── services/           # TripService & AlertEngine
│   │   └── handlers/           # HTTP router, local server, runtime container, monitor, Lambdas
│   ├── scripts/                # Lambda bundling (esbuild)
│   └── tests/                  # 11 test files (60 tests)
├── frontend/
│   ├── src/
│   │   ├── components/         # AppShell, JourneyPlannerForm, StationCombobox, ConnectionPreview, DemoControlsDrawer, LanguageSwitcher, UI primitives (+ retained JourneyCreatorModal & DesignSpecimen components)
│   │   ├── data/               # Static preview sample, station catalog & corridor train fixtures
│   │   ├── hooks/              # useTripSession (useSyncExternalStore store), animations
│   │   ├── i18n/               # Custom typed engine, formatters, station lookup, backend text mappers, 9 locale JSONs
│   │   ├── lib/                # API client, journey form validation/payload builder, train selection & route suggestions
│   │   └── styles/             # Design tokens, global styles, :lang() Indic typography/overflow guards, motion
│   └── tests/                  # 10 test files (68 tests incl. English baseline guard & i18n parity)
├── scripts/
│   └── check-i18n.mjs          # CLI validator for locale key & placeholder parity
├── docs/                       # Architecture, API, risk model, AWS deployment, and i18n docs
├── amplify.yml                 # AWS Amplify monorepo build spec (shared -> frontend/dist)
├── template.yaml               # AWS SAM template (ap-south-1)
└── package.json                # Root workspace scripts
```

---

## Multi-Language Support (i18n)

- **Supported Locales (9):** `en` (source of truth & fallback), `hi`, `kn`, `ta`, `te`, `ml`, `mr`, `bn`, `gu`.
- **Key Features:**
  - Compile-time strict key typing derived from `frontend/src/i18n/locales/en.json` (**407 keys**).
  - `{{placeholder}}` interpolation and `Intl.PluralRules` `_one` / `_other` selection.
  - Safe `localStorage` persistence (`try/catch` fallback), automatic `<html lang>` and `<title>` sync, and Latin digits in IST for railway-board readability.
  - `:lang()`-scoped Indic font fallbacks and line-height / narrow-viewport (`<= 360px`) overflow guards without changing English styling.
  - Backend-originated states, reasons, transitions, and error codes are mapped cleanly on the client so backend API contracts stay unchanged.
- **Validation:** `npm run i18n:check` verifies exact key parity and placeholder parity for all 8 Indic locales against `en.json`.
- **Native Review Tracking:** See [docs/i18n-glossary.md](docs/i18n-glossary.md), [docs/i18n-changed-keys.md](docs/i18n-changed-keys.md), and [docs/i18n-review-needed.md](docs/i18n-review-needed.md).

---

## Local Development

No AWS credentials or cloud services are needed.

```bash
# 1. Install dependencies
npm install

# 2. Run the backend (http://127.0.0.1:3001)
npm run dev

# 3. In a second terminal, run the frontend (http://localhost:5173, proxies /api -> :3001)
npm run dev:frontend
```

> **Windows PowerShell note:** If execution policy blocks `npm.ps1`, use `npm.cmd` (e.g., `npm.cmd run dev`).

---

## Scripts & Quality Gates

| Command | Description |
| :--- | :--- |
| `npm run dev` | Build `@fog-mode/shared` and start local backend at `127.0.0.1:3001` |
| `npm run dev:frontend` | Start Vite dev server at `localhost:5173` (proxies `/api` → `:3001`) |
| `npm run i18n:check` | Verify key parity and `{{placeholder}}` parity across all 8 Indic locales |
| `npm run typecheck` | Build `shared` and typecheck `backend` + `frontend` |
| `npm run test` | Run backend (60 tests) and frontend (68 tests) Vitest suites |
| `npm run build` | Build `shared`, bundle backend Lambdas (`esbuild`), and build frontend (`vite build`) |

Run `npm run test` standalone (not concurrently with `npm run build`) to avoid Vitest worker contention.

---

## API Overview

All routes are served identically by `localServer.ts` and the API Gateway HTTP API Lambda (`apiLambda.ts`). Full contract: [docs/api-contract.md](docs/api-contract.md).

| Method & Path | Purpose |
| :--- | :--- |
| `GET /health` | Service health check (`status: "ok"`, active `dataMode`, timestamp) |
| `GET /scenarios` | Lists the five preset two-leg demo journeys |
| `POST /trips` | Validates and creates a tracked two-leg trip (`201 Created`) |
| `GET /trips` | Lists active persisted trips |
| `GET /trips/:tripId` | Retrieves a trip and its chronological alert history (`404 TRIP_NOT_FOUND` if missing) |
| `POST /trips/:tripId/simulate` | Applies simulated delay / feed age, re-evaluates risk, updates trip & emits transition alert (`409` on CAS conflict) |
| `POST /monitor/run` | Re-evaluates all active trips and reports worst-case `dataSource` freshness (cooldown-protected; toggleable via `ENABLE_PUBLIC_MONITOR_RUN`) |

Every feed-backed response includes a `dataSource` object (`mode`, `label`, `lastUpdateAt`, `fetchedAt`, `dataAgeMin`, `isStale`).

---

## Configuration & Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `FEED_BACKEND` | `simulated` | Selects `SimulatedFeedProvider` (`simulated`, default), `LiveFeedProvider` (`live`, requires injected fetcher), or `RailKitFeedProvider` (`railkit`, requires `RAILKIT_API_KEY`) |
| `RAILKIT_API_KEY` | — | Optional external RailKit API key (never set in AWS for simulated deployments; only active when `FEED_BACKEND=railkit`) |
| `STORAGE_BACKEND` | in-memory (local) | Set to `dynamodb` (or supply table names / Lambda env) to require DynamoDB repositories |
| `TRIPS_TABLE_NAME` / `ALERTS_TABLE_NAME` | — | DynamoDB table names in AWS mode (fail-closed if missing in Lambda) |
| `ALERTS_TOPIC_ARN` | — | SNS topic ARN for email transition alerts in AWS mode |
| `MONITOR_RUN_COOLDOWN_SECONDS` | `10` | Per-container cooldown caching `POST /monitor/run` responses (`0` disables) |
| `ENABLE_PUBLIC_MONITOR_RUN` | `true` | Set to `false` in production to return `404` on public `POST /monitor/run` (use EventBridge instead) |
| `VITE_API_BASE_URL` | `/api` (Vite proxy) | Optional frontend override to point at a deployed API Gateway HTTP API |

---

## AWS Deployment

Backend deployment uses AWS SAM (`template.yaml`, region `ap-south-1`). Frontend monorepo hosting uses AWS Amplify (`amplify.yml`, building `@fog-mode/shared` before `@fog-mode/frontend` and publishing `frontend/dist` with `VITE_API_BASE_URL` configured in Amplify Console). See [docs/aws-deployment.md](docs/aws-deployment.md) for prerequisites, IAM boundary notes, throttling configuration, and security guidance.

```bash
npm run typecheck
npm run test
npm run build
sam validate --lint
sam build
sam deploy --parameter-overrides \
  EnvironmentName=dev \
  AllowedCorsOrigin="https://<your-frontend-domain>,http://localhost:5173" \
  AlertEmailSubscriber="you@example.com" \
  EnablePublicMonitorRun=false
```

---

## Documentation

| Document | Summary |
| :--- | :--- |
| [docs/architecture.md](docs/architecture.md) | System boundaries, `FeedProvider` seam, cold-start rehydration, and known limitations |
| [docs/risk-model.md](docs/risk-model.md) | Connection risk formulas, platform buffers, uncertainty bands, and state classification |
| [docs/api-contract.md](docs/api-contract.md) | Request/response schemas, error codes (`409 CONCURRENT_MODIFICATION`), and monitor cooldown |
| [docs/aws-deployment.md](docs/aws-deployment.md) | SAM template resources, throttling, IAM permissions, and deployment steps |
| [docs/aws-e2e-verification.md](docs/aws-e2e-verification.md) | End-to-end AWS verification checklist |
| [docs/i18n-audit.md](docs/i18n-audit.md) | Phase 0 string & backend-text audit |
| [docs/i18n-glossary.md](docs/i18n-glossary.md) | Approved railway terminology across all 9 languages + plain-language style note |
| [docs/i18n-changed-keys.md](docs/i18n-changed-keys.md) | Full before/after table of all 244 Tier A plain-language English key changes |
| [docs/i18n-review-needed.md](docs/i18n-review-needed.md) | Native-speaker review queue, scope notes, and manual QA checklist |

---

## Known Limitations

- **Simulated Telemetry & Timetable Only (Default):** Shipped AWS and local defaults use `SimulatedFeedProvider` (`DEMO_SIMULATED`) exclusively. Both `LiveFeedProvider` (`FEED_BACKEND=live`) and `RailKitFeedProvider` (`FEED_BACKEND=railkit` + `RAILKIT_API_KEY`) remain disabled by default; note that the optional `railkit@^6.0.5` npm dependency ships an obfuscated entry module (`index.obfuscated.js`) and is not activated in AWS.
- **No End-User Authentication:** API throttling, `/monitor/run` cooldown, and `ENABLE_PUBLIC_MONITOR_RUN=false` mitigate abuse and cost but are **not** authentication.
- **SNS / Email Bodies Stay English:** Multi-language localization currently covers the web UI; outbound email notifications remain English.
- **Secondary Indic Keys Awaiting Native Review:** All 8 Indic locales pass key/placeholder parity and script-purity checks with zero raw enum leaks; secondary keys awaiting plain-language polish and native speaker review are tracked in [docs/i18n-review-needed.md](docs/i18n-review-needed.md).
- **Tier B Layout Polish Pending:** Copy-only Tier A plain-language UX improvements are shipped; optional structural layout reordering (Tier B) is proposed and awaiting review.
