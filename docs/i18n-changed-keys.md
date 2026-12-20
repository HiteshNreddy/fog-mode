# Fog Mode — Plain-Language Tier A Changed i18n Keys

Generated from `git diff feat/i18n..HEAD` on `frontend/src/i18n/locales/en.json`.

- **Total English keys:** 354 (was 353)
- **Modified keys:** 243
- **Added keys:** 1 (`fallback.takeBackupHint`)
- **Removed keys:** 0 (all existing keys kept stable)

## Placeholder Changes

- `hero.summarySentence`: `[age, delay, leg1Line, leg2Line, worstCase]` → `[age, arrival, departure, needed, spare]`
- `transfer.body`: replaced `origin` with `needed` (matched across all 9 locales)
- `simulator.description`: removed `endpoint` (matched across all 9 locales)
- `errors.BACKEND_UNREACHABLE_AWS`: kept `{{url}}` (matched across all 9 locales)

## App Shell / Footer (`brand`) (1)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `brand.footerDataMode` | DATA MODE: {{mode}} · Illustrative demo fixtures only | {{mode}}, not live railway information. |

## Data Mode Disclosure (`dataMode`) (2)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `dataMode.DEMO_SIMULATED` | Simulated Rail Telemetry (Demo Fixture) | Demo data, not live railway information. |
| `dataMode.LIVE` | Live Rail Telemetry Feed | Live train data |

## Risk States, Summaries & Reasons (`risk`) (26)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `risk.state.SAFE` | SAFE | Safe |
| `risk.state.AT_RISK` | AT_RISK | At risk |
| `risk.state.MISSED` | MISSED | Missed |
| `risk.state.NEUTRAL` | DEMO_SIMULATED | Demo data |
| `risk.recoveredBadge` | RECOVERED TO SAFE | Safe again |
| `risk.platformRelation.same` | same | same platform |
| `risk.platformRelation.different` | different | to reach another platform |
| `risk.platformRelation.unknown` | unknown | if platform is unknown |
| `risk.summary.SAFE` | Connection safe ({{worstCase}} min worst-case slack remaining). | You should make your connection ({{worstCase}} min left even if delays grow). |
| `risk.summary.AT_RISK_stale` | Connection at risk due to stale data uncertainty (worst-case slack {{worstCase}} min). | Train data is out of date, so you might miss this connection ({{worstCase}} min if delays grow). |
| `risk.summary.AT_RISK_narrow` | Connection at risk with narrow margin (worst-case slack {{worstCase}} min). | Very little time to spare, so you might miss this connection ({{worstCase}} min if delays grow). |
| `risk.summary.MISSED` | Connection likely missed ({{slack}} min nominal slack after transfer requirement). | You will likely miss this connection ({{slack}} min to spare after changing trains). |
| `risk.reasons.TRANSFER_REQUIREMENT.title` | Transfer requirement | Time needed to change trains |
| `risk.reasons.TRANSFER_REQUIREMENT.detail` | {{transferNeeded}} min needed ({{userBuffer}} min user buffer + {{platformBuffer}} min {{relation}} platform buffer). | {{transferNeeded}} min needed ({{userBuffer}} min for you + {{platformBuffer}} min {{relation}}). |
| `risk.reasons.LEG1_DELAY.detailZero` | Leg 1 is currently running on schedule (0 min delay). | First train is running on time (0 min delay). |
| `risk.reasons.LEG1_DELAY.detailDelayed` | Leg 1 carries an estimated +{{delay}} min delay. | First train is about {{delay}} min late. |
| `risk.reasons.DATA_UNCERTAINTY.titleFresh` | Telemetry freshness | Train data is recent |
| `risk.reasons.DATA_UNCERTAINTY.titleStale` | Stale telemetry uncertainty | Train data is out of date |
| `risk.reasons.DATA_UNCERTAINTY.detailFresh` | Telemetry is {{age}} min old (baseline ±{{uncertainty}} min uncertainty). | Train data is {{age}} min old (could change by about {{uncertainty}} min). |
| `risk.reasons.DATA_UNCERTAINTY.detailStale` | Last update is {{age}} min old, expanding uncertainty to ±{{uncertainty}} min. | Train data is {{age}} min old, so this could change by about {{uncertainty}} min. |
| `risk.reasons.MISSED_CONNECTION.title` | Connection window missed | Connection missed |
| `risk.reasons.MISSED_CONNECTION.detail` | Nominal slack is {{slack}} min; even best-case slack ({{bestCase}} min) is <= 0 min. | You have {{slack}} min to spare; even in the best case ({{bestCase}} min), there is no time left. |
| `risk.reasons.CONNECTION_SLACK.titleSafe` | Comfortable margin | Enough time to spare |
| `risk.reasons.CONNECTION_SLACK.titleAtRisk` | Tight or uncertain margin | Very little time to spare |
| `risk.reasons.CONNECTION_SLACK.detailSafe` | Nominal slack is {{slack}} min, leaving {{worstCase}} min even in the worst-case bound. | You have {{slack}} min to spare, leaving {{worstCase}} min even if delays grow. |
| `risk.reasons.CONNECTION_SLACK.detailAtRisk` | Nominal slack is {{slack}} min, but worst-case slack drops to {{worstCase}} min under ±{{uncertainty}} min uncertainty. | You have {{slack}} min to spare, but if delays grow it could drop to {{worstCase}} min (could change by about {{uncertainty}} min). |

## Overview Hero Band (`hero`) (25)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `hero.seasonNote` | WINTER FOG DISPATCH · ILLUSTRATIVE DEMO | Winter fog demo · Not live |
| `hero.activeSession` | ACTIVE SESSION · {{shortId}} | Active trip · {{shortId}} |
| `hero.archivedJourney` | ARCHIVED JOURNEY · {{shortId}} | Past trip · {{shortId}} |
| `hero.offlinePill` | OFFLINE · READ-ONLY (503) | Offline · Read-only |
| `hero.agePill` | AGE {{age}} MIN | Updated {{age}} min ago |
| `hero.eyebrowOfflineWithTrip` | {{label}} · OFFLINE READ-ONLY (PRESERVED LAST EVALUATION) | {{label}} · Offline, showing last saved check |
| `hero.eyebrowOfflineNoTrip` | BACKEND OFFLINE (503) · STATIC ILLUSTRATIVE PREVIEW ONLY | Offline · Showing sample demo trip |
| `hero.eyebrowActive` | {{label}} · RESTORED BACKEND SESSION | {{label}} · Saved trip |
| `hero.eyebrowArchived` | {{label}} · ARCHIVED EXPIRED JOURNEY (NO LONGER MONITORED) | {{label}} · Past trip (no longer checked) |
| `hero.eyebrowStatic` | {{label}} · STATIC ILLUSTRATIVE PREVIEW (NO ACTIVE TRIP) | {{label}} · Sample trip preview |
| `hero.summarySentence` | {{leg1Line}} carries an estimated +{{delay}} min winter fog delay with {{age}}-minute-old telemetry, leaving {{worstCase}} min worst-case slack before {{leg2Line}}. | Your train arrives at {{arrival}}. The connection leaves at {{departure}}. You need {{needed}} minutes to change trains, so you have about {{spare}} minutes to spare. The train data is {{age}} minutes old, so this could change. |
| `hero.transferNeeded` | Transfer Needed | Time needed to change trains |
| `hero.transferSub` | {{userBuffer}}m + {{platformBuffer}}m ({{relation}}) | {{userBuffer}} for you + {{platformBuffer}} {{relation}} |
| `hero.nominalSlack` | Nominal Slack | Time to spare |
| `hero.depAt` | Dep {{time}} | Leaves {{time}} |
| `hero.worstCaseSlack` | Worst-Case Slack | If delays grow |
| `hero.uncertaintyBand` | ±{{uncertainty}} min band | Could change by ±{{uncertainty}} min |
| `hero.ctaSimulate` | Simulate Delay & Risk → | Try a delay → |
| `hero.ctaCustomize` | Customize Route | Change route |
| `hero.ctaMethodology` | How uncertainty works ↓ | How this is calculated ↓ |
| `hero.staleTelemetry` | STALE TELEMETRY | Out of date |
| `hero.freshTelemetry` | FRESH TELEMETRY | Up to date |
| `hero.ageOld` | {{age}}m old | {{age}}m ago |
| `hero.worstCaseFigure` | {{value}} min worst-case | {{value}} min if delays grow |
| `hero.uncertaintyMeta` | Uncertainty: ±{{uncertainty}} min | Could change by about {{uncertainty}} min |

## Backup Train Card (`fallback`) (16)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `fallback.kicker` | Next Feasible Service · {{mode}} | Backup train · {{mode}} |
| `fallback.recommendedKicker` | Recommended Fallback · {{mode}} | Backup train · {{mode}} |
| `fallback.tentativeBadge` | TENTATIVE · STALE TELEMETRY | Not guaranteed · Out of date |
| `fallback.figure` | {{serviceId}} · +{{slack}} min slack | {{serviceId}} · {{slack}} min to spare |
| `fallback.destinationTransfer` | Destination · Transfer | Destination · Change time |
| `fallback.destinationDetail` | {{destination}} (Plat {{platform}}) · {{transfer}}m req | {{destination}} (Platform {{platform}}) · {{transfer}} min needed |
| `fallback.reasonFresh` | Earliest later service with {{slack}} min nominal slack ({{transfer}} min transfer required). | Next later train with {{slack}} min to spare ({{transfer}} min needed to change trains). |
| `fallback.reasonTentative` | Earliest later service ({{slack}} min nominal slack, tentative under ±{{uncertainty}} min data uncertainty). | Next later train ({{slack}} min to spare, not guaranteed because data could change by about {{uncertainty}} min). |
| `fallback.warningHero` | Tentative fallback due to stale telemetry: uncertainty exceeds nominal slack — do not treat as guaranteed. | Train data is out of date, so this backup is not guaranteed. |
| `fallback.warningBand` | Tentative fallback due to stale telemetry: uncertainty exceeds nominal slack — verify live station boards before relying on this backup. | Train data is out of date, so check station boards before counting on this backup train. |
| `fallback.noneTitle` | No feasible backup service | No backup train found |
| `fallback.noneBody` | No later service in the DEMO_SIMULATED timetable fixture departs after predicted arrival plus required transfer time for {{origin}} → {{destination}}; Fog Mode never invents fallback trains. | No later train in this demo schedule leaves in time for {{origin}} → {{destination}}. Fog Mode never makes up trains. |
| `fallback.noneBandTitle` | No feasible backup service available | No backup train available |
| `fallback.noneBandBody` | No later train in the DEMO_SIMULATED timetable fixture departs after predicted arrival plus required transfer time for {{origin}} → {{destination}}. | No later train in this demo schedule leaves in time for {{origin}} → {{destination}}. |
| `fallback.bandSlack` | +{{slack}} min slack | {{slack}} min to spare |
| `fallback.takeBackupHint` | _(new key)_ | If you miss {{connectingTrain}}, take {{backupTrain}} at {{time}}. |

## Sub-Navigation Tabs (`tabs`) (3)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `tabs.sectionAria` | Journey breakdown, risk simulator, and alert history | Trip details, delay demo, and alert history |
| `tabs.transfer` | Transfer & Explainability | Why & details |
| `tabs.alerts` | Alert Deduplication & Simulator | Demo & alerts |

## Why & Details Tab (`transfer`) (13)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `transfer.bar` | {{state}} · TWO-LEG TRANSFER AT {{hub}} | {{state}} · Two-leg transfer at {{hub}} |
| `transfer.barMeta` | {{mode}} · {{age}} MIN OLD | {{mode}} · updated {{age}} min ago |
| `transfer.headingSafe` | Connection looks feasible under current bounds. | You look on track to make this connection. |
| `transfer.headingMissed` | Connection projected as missed. | You will likely miss this connection. |
| `transfer.headingAtRisk` | Why this connection is at risk. | Why you might miss this connection. |
| `transfer.body` | Your {{leg1Line}} ({{leg1Id}}) from {{origin}} arrives at {{hub}} at {{predictedArrival}} with a +{{delay}} min simulated delay. Switching to {{leg2Line}} ({{leg2Id}}) for {{destination}} leaves {{slack}} min nominal slack and {{worstCase}} min worst-case margin under ±{{uncertainty}} min uncertainty. | Your {{leg1Line}} ({{leg1Id}}) arrives at {{hub}} at {{predictedArrival}} (about {{delay}} min late). You need {{needed}} min to change trains for {{leg2Line}} ({{leg2Id}}) to {{destination}}. That leaves {{slack}} min to spare, or {{worstCase}} min if delays grow (could change by about {{uncertainty}} min). |
| `transfer.leg1Tag` | LEG 1 · {{id}} | First train · {{id}} |
| `transfer.leg1Meta` | {{line}} · Sched {{sched}} · Pred {{pred}} · Plat {{platform}} | {{line}} · Scheduled {{sched}}, expected {{pred}}, Platform {{platform}} |
| `transfer.hubTag` | TRANSFER HUB · {{hub}} | Change at · {{hub}} |
| `transfer.hubMeta` | {{minutes}} min required ({{relation}} platform rule) | {{minutes}} min needed ({{relation}}) |
| `transfer.leg2Tag` | LEG 2 · {{id}} | Connecting train · {{id}} |
| `transfer.leg2Meta` | {{line}} · Dep {{dep}} · Plat {{platform}} | {{line}} · Leaves {{dep}}, Platform {{platform}} |
| `transfer.ctaSimulator` | Run Delay & Telemetry Simulator → | Try a delay → |

## Demo & Alerts Simulator (`simulator`) (33)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `simulator.barTrip` | ALERT ENGINE & BACKEND SIMULATOR · TRIP {{shortId}} | Delay demo & alerts · Trip {{shortId}} |
| `simulator.barNoTrip` | ALERT ENGINE & BACKEND SIMULATOR · NO ACTIVE TRIP | Delay demo & alerts · No active trip |
| `simulator.statusOffline` | OFFLINE · READ-ONLY (503) | Offline · Read-only |
| `simulator.statusAwsConnected` | AWS BACKEND CONNECTED | Connected |
| `simulator.statusLocalConnected` | BACKEND CONNECTED (/api) | Connected (local) |
| `simulator.statusAwsDisconnected` | AWS BACKEND DISCONNECTED | Disconnected |
| `simulator.statusLocalDisconnected` | REQUIRES LOCAL BACKEND :3001 | Local server not running |
| `simulator.heading` | Simulate delay & verify idempotent alerts | Try a delay and see how the alert changes |
| `simulator.presetLabel` | Load Preset Scenario | Pick a demo scenario |
| `simulator.presets.safe-clear` | Clear Morning (0m delay · fresh) | Clear morning (on time · fresh data) |
| `simulator.presets.at-risk-stale` | Winter Fog & Stale Feed (3m · 24m old) | Winter fog & old data (3m late · 24m old) |
| `simulator.presets.missed-heavy` | Heavy Fog Disruption (18m · 6m old) | Heavy fog delay (18m late · 6m old) |
| `simulator.presets.recover-safe` | Recovery Window (1m · fresh) | Back on track (1m late · fresh data) |
| `simulator.presetTags.safe-clear` | SAFE | Safe |
| `simulator.presetTags.at-risk-stale` | AT_RISK | At risk |
| `simulator.presetTags.missed-heavy` | MISSED | Missed |
| `simulator.presetTags.recover-safe` | RECOVERY | Safe again |
| `simulator.description` | Every simulation dispatches a real request to {{endpoint}} and waits for verified backend output before animating state transitions or recording alert transitions. | Change the delay or data age, then run the demo to see the status and alerts update. |
| `simulator.delayLabel` | Leg 1 Delay (minutes) | Delay on first train (min) |
| `simulator.ageLabel` | Telemetry Age (minutes) | How old the train data is (min) |
| `simulator.errorTitle` | Simulation request failed | Could not run demo |
| `simulator.errorRetry` | Retry simulation | Try again |
| `simulator.monitorErrorTitle` | Monitor sweep failed | Could not check trips |
| `simulator.monitorErrorRetry` | Retry monitor | Try again |
| `simulator.runBusy` | Evaluating with backend… | Checking… |
| `simulator.runIdle` | Run Backend Simulation | Run demo |
| `simulator.monitorBusy` | Running monitor… | Checking trips… |
| `simulator.monitorIdle` | Run Monitor Sweep | Check all trips now |
| `simulator.customize` | Customize Journey | Change route |
| `simulator.duplicateBadge` | DUPLICATE ALERT SUPPRESSED | Repeat alert skipped |
| `simulator.monitorSummary` | Monitor evaluated {{evaluated}} trip(s) · {{transitions}} transition(s) · {{alerts}} alert(s) recorded ({{duplicates}} duplicate(s) suppressed) | Checked {{evaluated}} trip(s) · {{transitions}} status change(s) · {{alerts}} alert(s) saved ({{duplicates}} repeat skipped) |
| `simulator.delayInvalid` | Simulated delay must be a non-negative number of minutes. | Delay must be 0 or more minutes. |
| `simulator.ageInvalid` | Telemetry age must be zero or positive minutes. | Data age must be 0 or more minutes. |

## Alert History (`alerts`) (12)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `alerts.logTitle` | State-Transition Alert Log ({{count}}) | Alert history ({{count}}) |
| `alerts.emptyTitle` | SAFE → AT_RISK · AT_RISK → MISSED · RECOVERY | Safe to at risk, at risk to missed, then recovery |
| `alerts.emptyBody` | Trigger a simulation preset on the left to observe real backend state transitions, recovery alerts, and duplicate suppression. | Pick a scenario on the left to see status changes, recovery alerts, and skipped repeat alerts. |
| `alerts.keyLabel` | Key: {{key}} | Alert ID: {{key}} |
| `alerts.transition.ESCALATION_TO_AT_RISK` | ESCALATION_TO_AT_RISK | Now at risk |
| `alerts.transition.ESCALATION_TO_MISSED` | ESCALATION_TO_MISSED | Connection missed |
| `alerts.transition.RECOVERY_TO_SAFE` | RECOVERY_TO_SAFE | Safe again |
| `alerts.transition.RECOVERY_TO_AT_RISK` | RECOVERY_TO_AT_RISK | Back to at risk |
| `alerts.notificationStatus.RECORDED_LOCAL` | RECORDED_LOCAL | Saved locally |
| `alerts.notificationStatus.SUPPRESSED_DUPLICATE` | SUPPRESSED_DUPLICATE | Repeat skipped |
| `alerts.notificationStatus.PUBLISHED_SNS` | PUBLISHED_SNS | Sent via email topic |
| `alerts.notificationStatus.FAILED_SNS` | FAILED_SNS | Send failed |

## Data Transparency Band (`transparency`) (3)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `transparency.kicker` | Simulated Data Transparency | About this data |
| `transparency.heading` | Built on deterministic fixtures, never fake live feeds. | Demo data, not live railway information. |
| `transparency.body` | Every service, arrival time, platform assignment, and fallback option in this preview is marked {{mode}}. Risk evaluations only animate after verified backend responses or explicit static fixture loads. | Every train, time, platform, and backup option here uses {{mode}}. Status updates only after the demo service responds. |

## Loading / Empty / Offline / Archived Notices (`feedback`) (26)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `feedback.loadingDefault` | Evaluating simulated connection data... | Checking connection details… |
| `feedback.loadingRemote` | Restoring active trip session from AWS backend... | Restoring your saved trip… |
| `feedback.loadingLocal` | Restoring active trip session from local backend... | Restoring your saved trip… |
| `feedback.stale404Title` | Saved trip session cleared (404 TRIP_NOT_FOUND) | Saved trip not found |
| `feedback.stale404Retry` | Start New Tracked Trip | Start new trip |
| `feedback.offlineTitle` | Backend unreachable · Read-only mode (503) | Cannot reach service · Read-only |
| `feedback.offlineWithTrip` | {{message}} Preserving the last known evaluation for trip {{shortId}}. | {{message}} Showing the last saved check for trip {{shortId}}. |
| `feedback.offlineNoTripAws` | {{message}} Displaying illustrative static fixtures only — live tracking requires the AWS backend. | {{message}} Showing sample demo data only. |
| `feedback.offlineNoTripLocal` | {{message}} Displaying illustrative static fixtures only — live tracking requires the local backend. | {{message}} Showing sample demo data only. |
| `feedback.reconnect` | Reconnect Backend | Reconnect |
| `feedback.timeoutTitle` | Backend request timed out (504) | Request took too long |
| `feedback.genericErrorTitle` | Backend request failed ({{status}} {{code}}) | Request failed ({{status}} {{code}}) |
| `feedback.genericErrorWithTrip` | {{message}} Preserving the last known evaluation for trip {{shortId}}. | {{message}} Showing the last saved check for trip {{shortId}}. |
| `feedback.emptyTitle` | No active tracked trips on backend | No active trips yet |
| `feedback.emptyAws` | No active trips are currently stored on the AWS backend. The hero above displays static illustrative DEMO_SIMULATED data until you start a tracked trip. | No active trips are saved yet. You are seeing demo data until you start a trip. |
| `feedback.emptyLocal` | No trips are currently stored in the local backend. The hero above displays static illustrative DEMO_SIMULATED data until you start a tracked trip. | No active trips are saved yet. You are seeing demo data until you start a trip. |
| `feedback.emptyActionBusy` | Starting tracked trip… | Starting trip… |
| `feedback.emptyAction` | Start Demo Tracked Trip | Start demo trip |
| `feedback.availableTripsTitle_one` | {{count}} tracked trip available on backend | {{count}} saved trip available |
| `feedback.availableTripsTitle_other` | {{count}} tracked trips available on backend | {{count}} saved trips available |
| `feedback.availableTripsBody` | Select an existing backend trip to restore its evaluation and alert history, or start a new demo connection. | Open a saved trip to see its status and alerts, or start a new demo trip. |
| `feedback.restoreTrip` | Restore Trip ({{shortId}}) | Open trip ({{shortId}}) |
| `feedback.archivedBadge` | ARCHIVED · EXPIRED | Past trip |
| `feedback.archivedTitle` | Historical journey no longer actively monitored | This trip has already passed |
| `feedback.archivedAction` | Start Current-Time Demo Trip | Start new demo trip |
| `feedback.archivedBody` | Trip {{shortId}} has passed its departure monitoring window and was archived by the monitor (active: false). Historical assessment and alert history remain visible below for review. | Trip {{shortId}} is past its departure window and is no longer checked. Its last status and alert history stay below. |

## Error Messages (`errors`) (18)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `errors.TRIP_NOT_FOUND` | The requested trip could not be found on the backend. | The requested trip could not be found. |
| `errors.CONCURRENT_MODIFICATION` | This trip was updated elsewhere. Please retry with the latest state. | This trip was updated elsewhere. Please try again. |
| `errors.INVALID_INPUT` | One or more journey fields are invalid. Please review your entries. | One or more trip details look wrong. Please check your entries. |
| `errors.INVALID_JSON` | The request payload could not be parsed as valid JSON. | The request data could not be read. |
| `errors.PAYLOAD_TOO_LARGE` | The request payload exceeds the 1 MB limit. | The request data is too large (1 MB limit). |
| `errors.METHOD_NOT_ALLOWED` | This HTTP method is not supported on this route. | This action is not supported. |
| `errors.NOT_FOUND` | The requested route is unavailable. | The requested page or action is unavailable. |
| `errors.INTERNAL_ERROR` | An unexpected server error occurred. | Something went wrong on the server. |
| `errors.BACKEND_UNREACHABLE_AWS` | AWS backend API ({{url}}) is currently unreachable. | Cannot reach the service right now ({{url}}). |
| `errors.BACKEND_UNREACHABLE_LOCAL` | Local backend API (/api) is currently unreachable. | Cannot reach the local demo service right now. |
| `errors.TIMEOUT` | Backend request timed out. | The request timed out. |
| `errors.INVALID_RESPONSE` | Backend returned an empty or invalid JSON response. | The service sent an invalid response. |
| `errors.UNKNOWN_ERROR` | Unexpected session error. | Something went wrong. |
| `errors.HTTP_STATUS` | Request failed with status {{status}}. | Request failed ({{status}}). |
| `errors.staleCleared` | Saved session trip "{{tripId}}" was no longer found on the backend (404 TRIP_NOT_FOUND). The stale session reference has been cleared. | Saved trip "{{tripId}}" is no longer available and has been cleared. |
| `errors.retryAction` | Retry | Try again |
| `errors.retryRequest` | Retry Request | Try again |
| `errors.startNewSession` | Start New Trip Session | Start new trip |

## Change / Create Trip Modal (`modal`) (39)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `modal.title` | Create or Customize Two-Train Journey | Change or create your trip |
| `modal.subtitle` | POST /trips · DEMO_SIMULATED | Demo data, not live railway information. |
| `modal.presetsAria` | Scenario presets | Sample scenarios |
| `modal.presetsKicker` | Scenario Presets · DEMO_SIMULATED | Sample trips · Demo data |
| `modal.resetToActive` | Reset to active route | Reset to current trip |
| `modal.presetLoadedHint` | Loaded DEMO_SIMULATED preset: {{description}} You can edit any field below before creating the trip. | Loaded sample trip: {{description}} Edit any field below before saving. |
| `modal.presetDefaultHint` | Select a DEMO_SIMULATED scenario above to pre-fill historical fixtures, or edit the current-relative custom fields below. | Pick a sample trip above, or fill in your own trains below. |
| `modal.presetEmptyHint` | Scenario presets will appear here when {{endpoint}} responds. Custom fields below work directly with the {{target}} backend. | Sample trips appear when the service responds ({{endpoint}}). Custom fields below work with the {{target}} service. |
| `modal.targetAws` | AWS | cloud |
| `modal.leg1Aria` | Leg 1 incoming train | First train |
| `modal.leg1Kicker` | Leg 1 · Incoming Train | First train |
| `modal.leg1Origin` | Leg 1 Origin Station | Starting station |
| `modal.leg1Destination` | Transfer Station (Leg 1 Arrival) | Change station (arrival) |
| `modal.leg1ServiceId` | Leg 1 Service ID | Train number / ID |
| `modal.leg1LineName` | Leg 1 Train / Line Name | Train name |
| `modal.leg1ScheduledTime` | Leg 1 Scheduled Arrival (ISO-8601 w/ TZ) | Scheduled arrival time (with timezone) |
| `modal.leg1ScheduledHint` | Timezone offset required, e.g. 2026-12-17T06:30:00+05:30 or 2026-12-17T08:30:00Z | Include timezone, e.g. 2026-12-17T06:30:00+05:30 or 2026-12-17T08:30:00Z |
| `modal.leg1Delay` | Leg 1 Estimated Delay (min) | Current delay (min) |
| `modal.leg1Platform` | Leg 1 Platform (optional) | Platform (optional) |
| `modal.leg2Aria` | Leg 2 connecting train | Connecting train |
| `modal.leg2Kicker` | Leg 2 · Connecting Train | Connecting train |
| `modal.leg2Origin` | Transfer Station (Leg 2 Departure) | Change station (departure) |
| `modal.leg2Destination` | Destination Station | Final destination |
| `modal.leg2ServiceId` | Leg 2 Service ID | Train number / ID |
| `modal.leg2LineName` | Leg 2 Train / Line Name | Train name |
| `modal.leg2ScheduledTime` | Leg 2 Scheduled Departure (ISO-8601 w/ TZ) | Scheduled departure time (with timezone) |
| `modal.leg2Platform` | Leg 2 Platform (optional) | Platform (optional) |
| `modal.settingsAria` | Journey settings | Change time and alert settings |
| `modal.settingsKicker` | Transfer & Alert Settings | Buffer & alert settings |
| `modal.userBuffer` | Personal Buffer (min) | Extra time for you (min) |
| `modal.platformRelation` | Platform Relationship | Platform change |
| `modal.platformSameOption` | Same platform (+3m) | Same platform (+3 min) |
| `modal.platformDifferentOption` | Different platforms (+8m) | Different platforms (+8 min) |
| `modal.platformUnknownOption` | Unknown (+10m) | Not sure (+10 min) |
| `modal.alertEmail` | Alert Email (optional) | Alert email (optional) |
| `modal.alertEmailHint` | Optional — alerts are always logged locally in Stage C without live email delivery. | Optional — in local demo mode, alerts are saved here instead of emailing you. |
| `modal.createFailedTitle` | Trip creation failed | Could not create trip |
| `modal.creating` | Creating trip… | Saving trip… |
| `modal.createSubmit` | Create Tracked Trip | Save trip |

## Sample Scenario Presets (`scenarios`) (9)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `scenarios.indian-corridor-demo.title` | Indian Winter Corridor (Bengaluru → Mysuru → Mangaluru) | Bengaluru → Mysuru → Mangaluru |
| `scenarios.indian-corridor-demo.description` | Kaveri Express → Western Ghats Express via Mysuru Junction (starts SAFE with 1-minute-old DEMO_SIMULATED telemetry). | Kaveri Express to Western Ghats Express via Mysuru Junction (demo data, 1 min old). |
| `scenarios.clear-morning.description` | Fresh telemetry, minor 2-minute delay, and same-platform transfer leave a comfortable margin. | Recent data, 2 min delay, and same platform leave plenty of time. |
| `scenarios.tight-connection.description` | Cross-platform transfer with a 6-minute delay leaves only 1 minute of slack, inside baseline uncertainty. | Different platforms and a 6 min delay leave only 1 min to spare. |
| `scenarios.heavy-delay.description` | Severe 25-minute incoming delay pushes predicted arrival past the connecting train departure. | A 25 min delay pushes arrival past the connecting train departure. |
| `scenarios.old-observation.title` | Old Observation | Out-of-date Data |
| `scenarios.old-observation.description` | Nominal 6-minute slack looks sufficient, but 24-minute-old telemetry widens uncertainty to ±10 minutes. | Looks like 6 min to spare, but 24 min old data means this could change by about 10 min. |
| `scenarios.no-backup-service.title` | No Backup Service | No Backup Train |
| `scenarios.no-backup-service.description` | Late-night connection missed after the final scheduled departure on the corridor. | Late-night connection missed after the last train of the day. |

## Loader Copy (`loader`) (7)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `loader.ariaLabel` | Fog Mode initialization | Loading Fog Mode |
| `loader.stage1` | Preparing Indian winter rail assets… | Loading rail assets… |
| `loader.stage2` | Checking Milestone 3 dispatch engine… | Checking demo service… |
| `loader.stage3` | Dispatch environment ready | Ready |
| `loader.errorTitle` | Initialization interrupted | Could not finish loading |
| `loader.errorDetail` | Could not verify winter dispatch workspace initialization. Retry to reconnect. | Could not verify setup. Try again to reconnect. |
| `loader.retry` | Retry dispatch setup | Try again |

## How It Works / Methodology (`methodology`) (11)

| Key | Before (`feat/i18n`) | After (`feat/plain-language` Tier A) |
| :--- | :--- | :--- |
| `methodology.pill` | RISK METHODOLOGY | How it works |
| `methodology.heading` | How Fog Mode Quantifies Connection Uncertainty | How Fog Mode checks your connection |
| `methodology.summary` | Deterministic transfer math paired with explicit staleness bounds—never pretending old observations are certain. | Simple transfer math paired with honest limits when train data is old. |
| `methodology.step1Title` | Platform Buffers | Platform time |
| `methodology.step1Badge` | 3 / 8 / 10 MIN | 3 / 8 / 10 min |
| `methodology.step1Body` | Same platform adds 3 min; different platforms add 8 min; unknown platforms add 10 min on top of your personal buffer. | Adds 3 min for the same platform, 8 min for different platforms, or 10 min if the platform is unknown, on top of your own extra time. |
| `methodology.step2Title` | Telemetry Staleness | Out-of-date data |
| `methodology.step2Badge` | ±2 TO ±17 MIN | ±2 to ±17 min |
| `methodology.step2Body` | Uncertainty starts at ±2 min and grows by +1 min per 3 min of telemetry age (capped at ±17 min) so old data flags AT_RISK rather than false certainty. | Uncertainty starts at ±2 min and grows by 1 min for every 3 min of data age (up to ±17 min), so old data warns At risk instead of guessing. |
| `methodology.step3Title` | Fallback Services | Backup trains |
| `methodology.step3Body` | When connections narrow or fail, Fog Mode scans the DEMO_SIMULATED timetable fixture for the earliest feasible service without inventing trains. | If time gets tight or a connection is missed, Fog Mode checks the demo schedule for the next train you can catch. It never makes up trains. |
