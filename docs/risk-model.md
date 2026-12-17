# Fog Mode Risk & Uncertainty Model

## Purpose

Determine whether a traveller can make a two-train connection (`Leg 1 -> Transfer -> Leg 2`), quantify uncertainty caused by stale telemetry, explain why a connection is risky, and recommend the next feasible service.

## Inputs & Validation

- **Leg 1:** `serviceId`, `lineName`, `origin`, `destination` (transfer hub), `scheduledTime` (timezone-aware ISO-8601 arrival timestamp), `estimatedDelayMin` (`>= 0`), optional `platform`.
- **Leg 2:** `serviceId`, `lineName`, `origin` (transfer hub, must match `leg1.destination`), `destination`, `scheduledTime` (timezone-aware ISO-8601 departure timestamp), `estimatedDelayMin` (`>= 0`), optional `platform`.
- **User Transfer Buffer:** `userBufferMin` (`>= 0`).
- **Timestamps:** `now` and `lastUpdateAt` must be valid timezone-aware ISO-8601 timestamps (explicit `Z` or `±HH:MM` offset).

## Platform Buffer

| Platform Relationship | Buffer |
| :--- | :--- |
| `same` (both platforms known and equal) | `3` minutes |
| `different` (both platforms known and distinct) | `8` minutes |
| `unknown` (either platform omitted) | `10` minutes |

## Formula

1. **Transfer Required:**
   `transferNeededMin = userBufferMin + platformBufferMin`
2. **Predicted Arrival (Leg 1):**
   `predictedArrival = scheduledArrival1 + currentDelayMin`
3. **Data Age (minutes):**
   `dataAgeMin = max(0, minutesBetween(now, lastUpdateAt))`
4. **Uncertainty (minutes):**
   `uncertaintyMin = 2 + min(15, floor(dataAgeMin / 3))`
5. **Nominal Connection Slack (minutes):**
   `slackMin = minutesBetween(scheduledDeparture2, predictedArrival + transferNeededMin)`
6. **Uncertainty Bounds:**
   - `bestCaseSlackMin = slackMin + uncertaintyMin`
   - `worstCaseSlackMin = slackMin - uncertaintyMin`

## State Classification

| State | Condition | Meaning |
| :--- | :--- | :--- |
| `MISSED` | `bestCaseSlackMin <= 0` | Even under the optimistic bound, the connection cannot be made. |
| `AT_RISK` | `bestCaseSlackMin > 0` and `worstCaseSlackMin <= 0` | Connection is tight or stale telemetry introduces uncertainty that crosses the threshold. Stale data alone never forces `MISSED`. |
| `SAFE` | `worstCaseSlackMin > 0` | Even under the pessimistic bound, positive slack remains after transfer requirements. |

## Next Feasible Service

Searches the demo timetable fixture (`dataMode: "DEMO_SIMULATED"`) for the earliest connecting service on the Leg 2 corridor (`origin -> destination`, excluding the current `leg2.serviceId`, departing after `leg2.scheduledTime`) with positive slack (`candidateSlackMin > 0`) after accounting for `predictedArrival` and the candidate's `transferNeededMin`. Returns `null` when no feasible service exists; never invents services.
