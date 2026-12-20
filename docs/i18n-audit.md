# Fog Mode — Phase 0 i18n Audit

> **Branch:** `feat/i18n` (branched from `main` with prior hardening edits still uncommitted in the working tree — see Section 7).
> **Scope:** Read-only audit. No application source code has been modified yet.

---

## 1. Architecture & Library Recommendation

**Recommendation: Minimal typed custom i18n module OR `i18next` + `react-i18next`**

Comparing both options for Fog Mode (`React 19`, `Vite 6`, zero runtime translation APIs, 9 static locales: `en`, `hi`, `kn`, `ta`, `te`, `ml`, `mr`, `bn`, `gu`):

| Criterion | `i18next` + `react-i18next` | Custom Typed Module (`frontend/src/i18n/`) |
| :--- | :--- | :--- |
| Bundle size | ~15–20 KB gzipped | ~1.5 KB gzipped |
| Interpolation & `Intl.PluralRules` | Built-in (`{{var}}`, `_one`/`_other`) | Trivial ~40 lines using native `Intl.PluralRules` |
| Type-safe keys from `en.json` | Requires `i18next.d.ts` module augmentation (`CustomTypeOptions`) | Direct `typeof en` recursive dot-path key type |
| React 19 compatibility | `react-i18next` v15+ supports React 19 | Native `useSyncExternalStore` (matches existing `useTripSession` pattern) |
| Ecosystem & reviewer familiarity | Standard industry library | Zero external dependencies |
| Sandbox / install risk | Requires `npm install` (outside sandbox on Windows) | Zero new dependencies |

**Decision:** Use **`i18next` + `react-i18next`** if installing packages is desired, **or** a zero-dependency typed custom module following `useSyncExternalStore` (same pattern as `frontend/src/hooks/useTripSession.ts`).
**Recommended for this repo:** **`i18next` + `react-i18next`** wasn't installed yet; we recommend asking before adding dependencies, and our default recommendation is the **zero-dependency typed custom module** unless you specifically want `i18next` plugins later—both produce identical `t("namespace.key", { count, minutes })` APIs, strict `en.json` key typing, fallback to `en`, `Intl.PluralRules` pluralization, and `try/catch` `localStorage` persistence.

---

## 2. Frontend User-Visible String Inventory

### 2.1 HTML Shell & Document Metadata
| File | Type | Current Text | Notes |
| :--- | :--- | :--- | :--- |
| `frontend/index.html:2` | `<html lang>` | `"en"` | Update dynamically on locale change via `document.documentElement.lang`. |
| `frontend/index.html:11` | `<title>` | `"Fog Mode — Railway Connection Risk Assistant"` | Update dynamically via `document.title` on locale change; keep `"Fog Mode"` brand untranslated. |

### 2.2 `frontend/src/App.tsx`
| Line(s) | Category | Current Text |
| :--- | :--- | :--- |
| 24–26 | Nav items | `"Overview"`, `"Specimen"`, `"Methodology"` |
| 159–162 | Sky pills | `{ACTIVE_DATA_MODE}` (keep literal), `"RISK METHODOLOGY"` |
| 165–167 | Heading (`h1`) | `"How Fog Mode Quantifies Connection Uncertainty"` |
| 169–172 | Summary | `"Deterministic transfer math paired with explicit staleness bounds—never pretending old observations are certain."` |
| 185–193 | Step 01 Card | Kicker `"Step 01"`, title `"Platform Buffers"`, badge `"3 / 8 / 10 MIN"`, body `"Same platform adds 3 min; different platforms add 8 min; unknown platforms add 10 min on top of your personal buffer."` |
| 201–210 | Step 02 Card | Kicker `"Step 02"`, title `"Telemetry Staleness"`, badge `"±2 TO ±17 MIN"`, body `"Uncertainty starts at ±2 min and grows by +1 min per 3 min of telemetry age (capped at ±17 min) so old data flags AT_RISK rather than false certainty."` |
| 218–227 | Step 03 Card | Kicker `"Step 03"`, title `"Fallback Services"`, badge `{ACTIVE_DATA_MODE}`, body `"When connections narrow or fail, Fog Mode scans the DEMO_SIMULATED timetable fixture for the earliest feasible service without inventing trains."` |

### 2.3 `frontend/src/components/AppShell.tsx`
| Line(s) | Category | Current Text |
| :--- | :--- | :--- |
| 127 | Skip link | `"Skip to main content"` |
| 137 | `aria-label` | `"Fog Mode primary brand"` |
| 140 | Brand wordmark | `"Fog Mode"` (**DO NOT TRANSLATE**) |
| 144 | `aria-label` | `"Event partner branding"` |
| 147 | `alt` text | `"WeMakeDevs partner logo for AWS Winter Hacks"` |
| 150 | Label | `"Built for Winter Hacks"` |
| 156 | `aria-label` | `"Primary"` |
| 194 | Mode tag | `{dataMode}` (`DEMO_SIMULATED` — keep literal code; add human-readable tooltip/label if needed) |
| 201 | Button | `"Design Specimen"` |
| 208 | `aria-label` | `"Close navigation menu"` / `"Open navigation menu"` |
| 211 | Toggle button | `"Close"` / `"Menu"` |
| 225 | Footer text | `"Fog Mode · Two-Train Connection Risk Assistant · Built for WeMakeDevs × AWS Winter Hacks"` |
| 228 | Footer mode | `"DATA MODE: {{mode}} · Illustrative demo fixtures only"` |

### 2.4 `frontend/src/components/ConnectionPreview.tsx`
| Line(s) | Category | Current Text |
| :--- | :--- | :--- |
| 36–39 | Preset dropdown options | `"Clear Morning (0m delay · fresh)"` (tag `SAFE`), `"Winter Fog & Stale Feed (3m · 24m old)"` (tag `AT_RISK`), `"Heavy Fog Disruption (18m · 6m old)"` (tag `MISSED`), `"Recovery Window (1m · fresh)"` (tag `RECOVERY`) |
| 125–126 | Status pill | `"ACTIVE SESSION · {{shortId}}"`, `"ARCHIVED JOURNEY · {{shortId}}"` |
| 131 | Offline pill | `"OFFLINE · READ-ONLY (503)"` |
| 135 | Age pill | `"AGE {{age}} MIN"` |
| 158–164 | Eyebrow | `"{{label}} · OFFLINE READ-ONLY (PRESERVED LAST EVALUATION)"`, `"BACKEND OFFLINE (503) · STATIC ILLUSTRATIVE PREVIEW ONLY"`, `"{{label}} · RESTORED BACKEND SESSION"`, `"{{label}} · ARCHIVED EXPIRED JOURNEY (NO LONGER MONITORED)"`, `"{{label}} · STATIC ILLUSTRATIVE PREVIEW (NO ACTIVE TRIP)"` |
| 171–176 | Hero summary | `"{{leg1Line}} carries an estimated +{{delay}} min winter fog delay with {{age}}-minute-old telemetry, leaving {{worstCase}} min worst-case slack before {{leg2Line}}."` *(Must be one interpolation key, never concatenated fragments.)* |
| 187–211 | Facts bar | `"Transfer Needed"`, `"{{min}} min"`, `"{{user}}m + {{platform}}m ({{relation}})"`, `"Nominal Slack"`, `"Dep {{time}}"`, `"Worst-Case Slack"`, `"±{{uncertainty}} min band"` |
| 232, 239, 246 | Hero actions | `"Simulate Delay & Risk →"`, `"Customize Route"`, `"How uncertainty works ↓"` |
| 268–272 | Verdict badges | `"STALE TELEMETRY"`, `"FRESH TELEMETRY"`, `"{{age}}m old"`, `"RECOVERED TO SAFE"` |
| 277–286 | Verdict body | `"{{slack}} min worst-case"`, `{activeEval.summary}` (backend-originated), `"Best case: +{{best}} min"`, `"Uncertainty: ±{{unc}} min"` |
| 300–353 | Next Feasible Service card | `"Next Feasible Service · {{mode}}"`, `"TENTATIVE · STALE TELEMETRY"`, `"{{serviceId}} · +{{slack}} min slack"`, `"Destination · Transfer"`, `"{{dest}} (Plat {{platform}}) · {{transfer}}m req"`, `"TBD"`, `{nextFeasibleService.reason}` (backend-originated), `"Tentative fallback due to stale telemetry: uncertainty exceeds nominal slack — do not treat as guaranteed."`, `"No feasible backup service"`, `"No later service in the DEMO_SIMULATED timetable fixture departs after predicted arrival plus required transfer time for {{origin}} → {{destination}}; Fog Mode never invents fallback trains."` |
| 370 | `aria-label` | `"Journey breakdown, risk simulator, and alert history"` |
| 380, 388, 395 | Subnav tabs | `"Transfer & Explainability"`, `"Alert Deduplication & Simulator"`, `"Component Specimen"` |
| 406–407 | Loading label | `"Restoring active trip session from AWS backend..."`, `"Restoring active trip session from local backend..."` |
| 414–416 | 404 ErrorState | `"Saved trip session cleared (404 TRIP_NOT_FOUND)"`, `"Starting new trip…"`, `"Start New Tracked Trip"` |
| 424–430 | 503 ErrorState | `"Backend unreachable · Read-only mode (503)"`, `"{{msg}} Preserving the last known evaluation for trip {{shortId}}."`, `"{{msg}} Displaying illustrative static fixtures only — live tracking requires the AWS/local backend."`, `"Reconnect Backend"` |
| 438 | 504 ErrorState | `"Backend request timed out (504)"` |
| 448 | Generic ErrorState | `"Backend request failed ({{status}} {{code}})"` |
| 463–476 | EmptyStates | `"No active tracked trips on backend"`, `"No active trips are currently stored on the AWS/local backend..."`, `"Starting tracked trip…"`, `"Start Demo Tracked Trip"`, `"{{count}} tracked trip/trips available on backend"` (**pluralized**), `"Select an existing backend trip..."`, `"Restore Trip ({{shortId}})"` |
| 488–503 | Archived banner | `"ARCHIVED · EXPIRED"`, `"Historical journey no longer actively monitored"`, `"Start Current-Time Demo Trip"`, `"Trip {{shortId}} has passed its departure monitoring window and was archived by the monitor (active: false). Historical assessment and alert history remain visible below for review."` |
| 514–572 | Transfer tab | `"{{state}} · TWO-LEG TRANSFER AT {{hub}}"`, `"{{mode}} · {{age}} MIN OLD"`, headings (`"Connection looks feasible under current bounds."`, `"Connection projected as missed."`, `"Why this connection is at risk."`), full paragraph with Leg 1/Leg 2/delay/slack/uncertainty, `"LEG 1 · {{id}}"`, `"Sched"`, `"Pred"`, `"Plat"`, `"TRANSFER HUB · {{hub}}"`, `"{{min}} min required ({{relation}} platform rule)"`, `"LEG 2 · {{id}}"`, `"Dep"`, buttons `"Run Delay & Telemetry Simulator →"`, `"Inspect UI Component Specimen"` |
| 597–598 | Reasons list | `{reason.title}`, `{reason.detail}` (backend-originated — map by `reason.code` + `margins`) |
| 611–624 | Simulator bar | `"ALERT ENGINE & BACKEND SIMULATOR · TRIP {{shortId}}"`, `"NO ACTIVE TRIP"`, `"OFFLINE · READ-ONLY (503)"`, `"AWS BACKEND CONNECTED"`, `"BACKEND CONNECTED (/api)"`, `"AWS BACKEND DISCONNECTED"`, `"REQUIRES LOCAL BACKEND :3001"` |
| 631–660 | Simulator form | `"Simulate delay & verify idempotent alerts"`, `"Load Preset Scenario"`, `"Every simulation dispatches a real request to POST /trips/:tripId/simulate..."`, `"Leg 1 Delay (minutes)"`, `"Telemetry Age (minutes)"` |
| 666–678 | Sim/Monitor errors | `"Simulation request failed"`, `"Retry simulation"`, `"Monitor sweep failed"`, `"Retry monitor"` |
| 691–719 | Simulator buttons & status | `"Evaluating with backend…"`, `"Run Backend Simulation"`, `"Running monitor…"`, `"Run Monitor Sweep"`, `"Customize Journey"`, `"DUPLICATE ALERT SUPPRESSED"`, `"Monitor evaluated {{evaluated}} trip(s) · {{transitions}} transition(s) · {{alerts}} alert(s) recorded ({{duplicates}} duplicate(s) suppressed)"` (**pluralized**) |
| 726–768 | Alert log | `"State-Transition Alert Log ({{count}})"`, empty state `"SAFE → AT_RISK · AT_RISK → MISSED · RECOVERY"`, `"Trigger a simulation preset on the left..."`, `{alert.transitionType}`, `{alert.summary}`, `{alert.notificationStatus}`, `{alert.notificationDetail}`, `"Key: {{key}}"` |
| 786–836 | Transparency band | `"Simulated Data Transparency"`, `"Built on deterministic fixtures, never fake live feeds."`, `"Every service, arrival time, platform assignment, and fallback option in this preview is marked {{mode}}..."`, `"Recommended Fallback · {{mode}}"`, `"Platform {{platform}}"`, `"+{{slack}} min slack"`, tentative warning, `"No feasible backup service available"` |

### 2.5 `frontend/src/components/JourneyCreatorModal.tsx`
- Modal `title`: `"Create or Customize Two-Train Journey"`, `subtitle`: `"POST /trips · DEMO_SIMULATED"`
- Section `aria-label`s & kickers: `"Scenario presets"`, `"Scenario Presets · DEMO_SIMULATED"`, `"Reset to active route"`, `"Leg 1 incoming train"`, `"Leg 1 · Incoming Train"`, `"Leg 2 connecting train"`, `"Leg 2 · Connecting Train"`, `"Journey settings"`, `"Transfer & Alert Settings"`
- Preset hints: `"Loaded DEMO_SIMULATED preset: {{description}} You can edit any field below before creating the trip."`, `"Select a DEMO_SIMULATED scenario above to pre-fill historical fixtures, or edit the current-relative custom fields below."`, `"Scenario presets will appear here when {{endpoint}} responds..."`
- Input labels/placeholders/hints: all Leg 1 & Leg 2 station, service ID, line name, ISO-8601 timestamp (`hint`), estimated delay, optional platform (`e.g. 2` / `e.g. 4`), `"Personal Buffer (min)"`, `"Platform Relationship"` (`Same platform (+3m)`, `Different platforms (+8m)`, `Unknown (+10m)`), `"Alert Email (optional)"`, placeholder `"traveller@fogmode.demo"`, hint `"Optional — alerts are always logged locally in Stage C without live email delivery."`
- Submit/Cancel/Error: `"Trip creation failed"`, `"Cancel"`, `"Creating trip…"`, `"Create Tracked Trip"`

### 2.6 `frontend/src/components/DesignSpecimen.tsx`
- Sky pills (`"DESIGN SPECIMEN"`), heading (`"Editorial Winter Tokens & Primitives"`), summary, 6 palette swatch names (`Midnight Navy`, `Winter Sky`, `Electric Blue`, `Pure Snow Canvas`, `Soft Ice Band`, `Warm Chai Accent`), section kickers/titles, button demos (`"Processing…"`, `"Confirmed"`, `"Primary Action"`, `"Open Modal"`, `"Destructive"`, `"Disabled"`), dropdown & select options, `StatusIndicator` (`"STALE DATA"`, `"1 min old"`, `"24 min old"`), input labels/hints/preview errors, resilience demos (`LoadingState`, `EmptyState`, `ErrorState`), specimen modal copy.

### 2.7 Other Components
| File | Current Text |
| :--- | :--- |
| `Badge.tsx` | Default labels: `"SAFE"`, `"AT_RISK"`, `"MISSED"`, `"DEMO_SIMULATED"` (keep `data-state-key` enum untranslated; translate display labels) |
| `FeedbackStates.tsx` | Defaults: `"Evaluating simulated connection data..."`, `"Try again"` |
| `Modal.tsx` | `"Close"` and `aria-label="Close modal"` |
| `WinterLoader.tsx` | `aria-label="Fog Mode initialization"`, `"Preparing Indian winter rail assets…"`, `"Checking Milestone 3 dispatch engine…"`, `"Dispatch environment ready"`, `"Initialization interrupted"`, `"Could not verify winter dispatch workspace initialization. Retry to reconnect."`, `"Retry dispatch setup"` |
| `SnowfallBackdrop.tsx`, `WinterLandscape.tsx`, `PixelArtAccents.tsx`, `FogModeLogo.tsx`, `WinterCursor.tsx` | **Zero user-visible text** (purely decorative SVGs/images with `aria-hidden="true"` and empty `alt=""`). |

### 2.8 `frontend/src/lib/` & `frontend/src/hooks/` & `frontend/src/data/`
- **`journeyForm.ts`**:
  - `INDIAN_CORRIDOR_SCENARIO` title & description
  - All 15+ validation messages in `validateJourneyForm(...)` (origin, destination, station mismatch, service ID, line name, ISO timestamp format, Leg 2 after Leg 1, delay >= 0, buffer >= 0, platform relationship matching rules, email format)
  - `formatIndianTime` / `formatIndianDateTime` — currently hardcoded `"en-IN"` and `"IST"` suffix; switch to active locale with Latin digits (`-u-nu-latn` or `numberingSystem: "latn"`) via a single config flag while keeping `timeZone: "Asia/Kolkata"`.
- **`fogModeApi.ts`**:
  - Error messages: configuration missing error, `"AWS/Local backend API ({{url}}) is currently unreachable."`, `"Request failed with status {{status}}."`, `"Backend returned an empty or invalid JSON response."`, `"Backend request timed out."`
- **`useTripSession.ts`**:
  - Action labels (`"Retry"`, `"Reconnect Backend"`, `"Retry Request"`, `"Start New Trip Session"`), `"Unexpected session error."`, stale 404 recovery message, sim validation messages (`"Simulated delay must be a non-negative number of minutes."`, `"Telemetry age must be zero or positive minutes."`).
- **`staticPreview.ts`**:
  - `scenarioTitle`, `seasonNote`, `evaluation.summary`, `reasons[].title/detail`, `nextFeasibleService.reason`, `dataSource.label`.

---

## 3. Backend-Originated Strings Reaching the UI

Per Phase 3, **do not modify backend to emit non-English strings**; translate on the frontend using existing structured codes and fields.

| Origin | Field / Message | Current Production | Structured Data Already Available? | Phase 3 Strategy |
| :--- | :--- | :--- | :--- | :--- |
| `riskEngine.ts` | `assessment.summary` | `buildSummary(state, slackMin, worstCaseSlackMin, isStale)` | **Yes** (`state`, `margins.slackMin`, `margins.worstCaseSlackMin`, `dataSource.isStale`) | Rebuild localized summary on frontend from structured fields. |
| `riskEngine.ts` | `reasons[].title`, `reasons[].detail` | `buildReasons(...)` | **Yes** (`reason.code` + `margins` + `currentDelayMin` + `isStale`) | Map `RiskReasonCode` → localized title/detail with `margins` interpolation. |
| `nextService.ts` | `nextFeasibleService.reason` | Template string in `findNextFeasibleService` | **Yes** (`slackMin`, `transferNeededMin`, `uncertaintyMin`, `isTentativeDueToStaleData`) | Rebuild localized string on frontend. |
| `simulatedFeed.ts` / `liveFeedProvider.ts` | `dataSource.label` | `"Simulated Rail Telemetry (Demo Fixture)"` / `"Live Rail Telemetry Feed (Injected Adapter)"` | **Yes** (`dataSource.mode`) | Map `dataSource.mode` → localized human-readable label. |
| `scenarios.ts` | `scenario.title`, `scenario.description` | Hardcoded English in `SCENARIO_PRESETS` | **Yes** (`scenario.id`) | Map `scenario.id` → localized title & description. |
| `alertEngine.ts` | `alert.summary` | `"[DEMO_SIMULATED] PREV -> CURR: summary"` | **Yes** (`dataSourceMode`, `previousState`, `currentState`, `transitionType`) | Map transition type + states on frontend; keep raw backend `summary` as English fallback. |
| `localNotificationAdapter.ts` / `snsNotificationAdapter.ts` | `alert.notificationDetail` | English string with email or `MessageId` | **Partial** (`notificationStatus` exists; `MessageId` is only in string) | Map `NotificationStatus` → localized status label; keep raw detail as secondary English fallback (avoid breaking API contract). |
| `httpRouter.ts` / `tripService.ts` | `error.message` | English message | **Yes** (`error.code`: `INVALID_INPUT`, `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `METHOD_NOT_ALLOWED`, `TRIP_NOT_FOUND`, `CONCURRENT_MODIFICATION`, `NOT_FOUND`, `INTERNAL_ERROR`) | Map `error.code` → localized user-friendly message; fall back to `error.message` for unmapped codes. |
| `snsNotificationAdapter.ts` | Email subject/body | English `[DEMO_SIMULATED]` / `[LIVE]` | N/A | **Out of scope (future work)** — keep SNS/email content English as requested. |

---

## 4. Do-Not-Translate List

- Brand name: **`Fog Mode`**, partner names **`WeMakeDevs`**, **`AWS Winter Hacks`**
- Train / service IDs: `FM-101`, `FM-103`, `FM-105`, `FM-107`, `FM-165`, `FM-199`, `FM-204`–`FM-218`, `FM-268`, `FM-272`, `FM-274`, `FM-276`, `FM-299`
- Platform numbers (`1`, `2`, `3`, `4`, `5`), route paths (`/health`, `/scenarios`, `/trips`, `/trips/:tripId/simulate`, `/monitor/run`, `/api`), HTTP status codes (`400`, `404`, `409`, `503`, `504`), env var names, CSS tokens (`--fm-*`), hex codes, idempotency keys
- Code enums in `data-*` attributes and raw code tags: `SAFE`, `AT_RISK`, `MISSED`, `DEMO_SIMULATED`, `LIVE`, `TRIP_NOT_FOUND`, `CONCURRENT_MODIFICATION`
  - **Note:** Human-readable badges, status labels, and demo disclosure explanations **must** be translated and remain visible in every language alongside `DEMO_SIMULATED`.
- Station names:
  - Real places (local-script lookup table allowed where confident): `Bengaluru City`, `Mysuru Junction`, `Mangaluru Central`
  - Fictional demo stations (**transliterate, do not translate**): `Frostwick Junction`, `Northpine Terminal`, `Snowcap Ridge`, `Harbor Central`

---

## 5. Planned i18n Directory & Key Structure

```
frontend/src/i18n/
  index.ts            # locale store, t(), plural rules, localStorage persistence, <html lang> & <title> sync
  format.ts           # Intl.DateTimeFormat / Intl.NumberFormat with Latin-digit config flag
  stations.ts         # Optional real-station local-script lookup + fictional transliteration
  locales/
    en.json           # Source of truth (fallback)
    hi.json           # हिन्दी
    kn.json           # ಕನ್ನಡ
    ta.json           # தமிழ்
    te.json           # తెలుగు
    ml.json           # മലയാളം
    mr.json           # मराठी
    bn.json           # বাংলা
    gu.json           # ગુજરાતી
```

Planned namespaces: `common`, `nav`, `brand`, `hero`, `risk`, `transfer`, `simulator`, `alerts`, `fallback`, `modal`, `validation`, `scenarios`, `errors`, `feedback`, `loader`, `methodology`, `specimen`, `footer`, `language`.

---

## 6. Visual / SVG / Font Findings

- **No text inside SVG, canvas, or pixel art:** `FogModeLogo.tsx`, `PixelArtAccents.tsx`, `WinterLandscape.tsx`, `SnowfallBackdrop.tsx`, and `WinterCursor.tsx` contain zero text nodes.
- **Font loading:** `frontend/src/styles/tokens.css` currently defines `--fm-font-editorial` / `--fm-font-sans` as `"Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif` with no external `@font-face` or Google Fonts link in `index.html`. Phase 5 will add `:lang()`-scoped Noto Sans fallback stacks (without changing English font stacks) and `:lang()`-scoped line-height adjustments only where Indic scripts clip.

---

## 7. Pre-Existing Working Tree Note

When creating branch `feat/i18n`, `main` already had uncommitted backend/doc hardening changes from the previous session (24 modified files + 2 new files: `liveFeedProvider.ts`, `liveFeedProvider.test.ts`). Before starting Phase 1 commits, please confirm whether you want those hardening changes committed first as a baseline commit on `feat/i18n` (or left out).
