import type { DataSourceMetadata, MonitorRunResult } from "@fog-mode/shared";
import { resolveNowTimestamp } from "../core/riskEngine.js";
import type { TripRepository } from "../repositories/tripRepository.js";
import type { TripService } from "../services/tripService.js";

export interface MonitorHandlerDependencies {
  readonly tripRepository: TripRepository;
  readonly tripService: TripService;
  readonly clock?: () => Date;
}

export class MonitorHandler {
  private readonly clock: () => Date;

  constructor(private readonly deps: MonitorHandlerDependencies) {
    this.clock = deps.clock ?? (() => new Date());
  }

  async run(nowOverride?: string | Date): Promise<MonitorRunResult> {
    const nowInput = nowOverride ?? this.clock();
    const nowIso = new Date(resolveNowTimestamp(nowInput)).toISOString();
    const activeTrips = await this.deps.tripRepository.listActive();

    let transitionsDetected = 0;
    let alertsRecorded = 0;
    let duplicatesSuppressed = 0;
    let latestDataSource: DataSourceMetadata = {
      mode: "DEMO_SIMULATED",
      label: "Simulated Rail Telemetry (Demo Fixture)",
      lastUpdateAt: nowIso,
      fetchedAt: nowIso,
      dataAgeMin: 0,
      isStale: false
    };

    for (const trip of activeTrips) {
      const outcome = await this.deps.tripService.evaluateExistingTrip(trip, nowIso);
      latestDataSource = outcome.dataSource;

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

    return {
      evaluatedCount: activeTrips.length,
      transitionsDetected,
      alertsRecorded,
      duplicatesSuppressed,
      evaluatedAt: nowIso,
      dataSource: latestDataSource
    };
  }
}
