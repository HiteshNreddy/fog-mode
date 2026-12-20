import type { DataSourceMetadata, MonitorRunResult } from "@fog-mode/shared";
import { parseTimezoneAwareTimestamp, resolveNowTimestamp } from "../core/riskEngine.js";
import { TripConcurrencyError, type TripRepository } from "../repositories/tripRepository.js";
import type { TripService } from "../services/tripService.js";

export const TRIP_MONITOR_EXPIRY_GRACE_MIN = 60;
const MS_PER_MINUTE = 60_000;

export interface MonitorHandlerDependencies {
  readonly tripRepository: TripRepository;
  readonly tripService: TripService;
  readonly clock?: () => Date;
  readonly expiryGraceMin?: number;
}

export class MonitorHandler {
  private readonly clock: () => Date;
  private readonly expiryGraceMin: number;

  constructor(private readonly deps: MonitorHandlerDependencies) {
    this.clock = deps.clock ?? (() => new Date());
    this.expiryGraceMin = deps.expiryGraceMin ?? TRIP_MONITOR_EXPIRY_GRACE_MIN;
  }

  async run(nowOverride?: string | Date): Promise<MonitorRunResult> {
    const nowInput = nowOverride ?? this.clock();
    const nowMs = resolveNowTimestamp(nowInput);
    const nowIso = new Date(nowMs).toISOString();
    const activeTrips = await this.deps.tripRepository.listActive();

    let evaluatedCount = 0;
    let archivedExpiredCount = 0;
    let transitionsDetected = 0;
    let alertsRecorded = 0;
    let duplicatesSuppressed = 0;
    let aggregatedDataSource: DataSourceMetadata | null = null;
    let oldestLastUpdateMs = Number.POSITIVE_INFINITY;
    let anyStale = false;
    let anySimulated = false;

    for (const trip of activeTrips) {
      const leg2DepartureMs = parseTimezoneAwareTimestamp(
        trip.journey.leg2.scheduledTime,
        "leg2.scheduledTime"
      );
      const expiresAtMs = leg2DepartureMs + this.expiryGraceMin * MS_PER_MINUTE;

      if (nowMs > expiresAtMs) {
        try {
          await this.deps.tripRepository.save(
            {
              ...trip,
              active: false,
              updatedAt: nowIso
            },
            {
              expectedStateEpoch: trip.stateEpoch,
              expectedUpdatedAt: trip.updatedAt
            }
          );
          archivedExpiredCount += 1;
        } catch (error) {
          if (!(error instanceof TripConcurrencyError)) {
            throw error;
          }
        }
        continue;
      }

      let outcome;
      try {
        outcome = await this.deps.tripService.evaluateExistingTrip(trip, nowIso);
      } catch (error) {
        if (error instanceof TripConcurrencyError) {
          continue;
        }
        throw error;
      }
      evaluatedCount += 1;

      const lastUpdateMs = parseTimezoneAwareTimestamp(
        outcome.dataSource.lastUpdateAt,
        "dataSource.lastUpdateAt"
      );
      if (outcome.dataSource.isStale) {
        anyStale = true;
      }
      if (outcome.dataSource.mode === "DEMO_SIMULATED") {
        anySimulated = true;
      }
      if (aggregatedDataSource === null || lastUpdateMs < oldestLastUpdateMs) {
        oldestLastUpdateMs = lastUpdateMs;
        aggregatedDataSource = outcome.dataSource;
      }

      if (outcome.transitionDetected) {
        transitionsDetected += 1;
      }
      if (outcome.alertEmitted) {
        alertsRecorded += 1;
      }
      if (outcome.deduplicated) {
        duplicatesSuppressed += 1;
      }
    }

    const finalDataSource: DataSourceMetadata =
      aggregatedDataSource !== null
        ? {
            ...aggregatedDataSource,
            mode: anySimulated ? "DEMO_SIMULATED" : aggregatedDataSource.mode,
            isStale: anyStale
          }
        : {
            mode: "DEMO_SIMULATED",
            label: "Simulated Rail Telemetry (Demo Fixture)",
            lastUpdateAt: nowIso,
            fetchedAt: nowIso,
            dataAgeMin: 0,
            isStale: false
          };

    if (archivedExpiredCount > 0) {
      console.info(
        JSON.stringify({
          event: "fog_mode_expired_trips_archived",
          archivedExpiredCount,
          evaluatedAt: nowIso,
          dataMode: finalDataSource.mode
        })
      );
    }

    return {
      evaluatedCount,
      transitionsDetected,
      alertsRecorded,
      duplicatesSuppressed,
      evaluatedAt: nowIso,
      dataSource: finalDataSource
    };
  }
}
