# Fog Mode Risk & Uncertainty Model

## Purpose

Determine whether a traveller can make a two-train connection (`Leg 1 -> Transfer -> Leg 2`), quantify uncertainty caused by stale telemetry, explain why a connection is risky, and recommend the next feasible service.

## Inputs

- **Leg 1:** `serviceId`, `origin`, `destination` (transfer hub), `scheduledArrival` (ISO timestamp), `estimatedDelayMinutes` (`>= 0`).
- **Leg 2:** `serviceId`, `origin` (transfer hub), `destination`, `scheduledDeparture` (ISO timestamp), `estimatedDelayMinutes` (`>= 0`).
- **Transfer Parameters:**
  - `minTransferMinutes`: Station minimum walking/platform-change time (default e.g. `6` min).
  - `safetyBufferMinutes`: Additional cushion separating comfortable connections from borderline ones (default e.g. `4` min).
- **Data Freshness:**
  - `feedAgeSeconds`: Age of the latest telemetry reading.
  - `staleThresholdSeconds`: Threshold beyond which telemetry is considered stale (e.g. `120` s).

## Derived Margins

1. **Estimated Leg 1 Arrival:**
   `estimatedLeg1Arrival = leg1.scheduledArrival + leg1.estimatedDelayMinutes`
2. **Estimated Leg 2 Departure:**
   `estimatedLeg2Departure = leg2.scheduledDeparture + leg2.estimatedDelayMinutes`
3. **Nominal Transfer Margin (minutes):**
   `nominalMarginMinutes = (estimatedLeg2Departure - estimatedLeg1Arrival) / 60_000`
4. **Staleness Uncertainty Penalty (minutes):**
   - `feedAgeSeconds <= 120`: `0` min (Fresh)
   - `121 <= feedAgeSeconds <= 300`: `3` min (Slightly stale)
   - `feedAgeSeconds > 300`: `6` min (Stale / Foggy telemetry)
5. **Pessimistic Transfer Margin (minutes):**
   `pessimisticMarginMinutes = nominalMarginMinutes - uncertaintyMinutes`

## State Classification

| State | Condition | Meaning |
| :--- | :--- | :--- |
| `MISSED` | `nominalMarginMinutes < minTransferMinutes` | Expected arrival leaves less than minimum transfer time. |
| `AT_RISK` | `nominalMarginMinutes >= minTransferMinutes` **and** (`nominalMarginMinutes < minTransferMinutes + safetyBufferMinutes` **or** `pessimisticMarginMinutes < minTransferMinutes`) | Connection is tight or stale-data uncertainty could push it below minimum transfer time. |
| `SAFE` | `pessimisticMarginMinutes >= minTransferMinutes + safetyBufferMinutes` | Both nominal and worst-case margins exceed minimum transfer plus safety buffer. |

## Explainability

Every assessment returns structured `RiskReason` entries covering:
- Nominal transfer window vs. minimum required transfer time.
- Leg 1 / Leg 2 delay impact in minutes.
- Feed freshness and how many uncertainty minutes stale telemetry added.

## Next Feasible Service

When evaluating a connection (especially `AT_RISK` or `MISSED`), the engine scans the Leg 2 corridor timetable fixture for the earliest departure satisfying:

`candidate.scheduledDeparture >= estimatedLeg1Arrival + minTransferMinutes + uncertaintyMinutes`

If a service clears `minTransferMinutes` nominally but not with `uncertaintyMinutes`, it is marked as conditional/tentative so the traveller understands the stale-data caveat.
