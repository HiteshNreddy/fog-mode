import type { SimulatedDataSourceMetadata } from "@fog-mode/shared";
import { estimateLegMetrics } from "../core/distanceModel.js";
import {
  minutesBetween,
  parseTimezoneAwareTimestamp,
  resolveNowTimestamp,
  STALE_DATA_THRESHOLD_MINUTES
} from "../core/riskEngine.js";
import { SCENARIO_PRESETS } from "../data/scenarios.js";
import type { FeedProvider, FeedQuery, FeedReading } from "./feedProvider.js";

export interface SimulatedFeedReading extends FeedReading {
  readonly dataSource: SimulatedDataSourceMetadata;
}

export interface TripSimulationOverride {
  readonly delayMin: number;
  readonly lastUpdateAt: string;
  readonly leg2DelayMin?: number;
  readonly recordedAt?: string;
}

const DEFAULT_FALLBACK_DELAYS_MIN: readonly number[] = [2, 6, 11, 18, 4];

function computeDeterministicServiceDelay(serviceId: string): number {
  let hash = 0;
  for (let i = 0; i < serviceId.length; i += 1) {
    hash = (hash * 31 + serviceId.charCodeAt(i)) >>> 0;
  }
  return DEFAULT_FALLBACK_DELAYS_MIN[hash % DEFAULT_FALLBACK_DELAYS_MIN.length] ?? 4;
}

export class SimulatedFeedProvider implements FeedProvider {
  private readonly tripOverrides = new Map<string, TripSimulationOverride>();

  setTripSimulation(tripId: string, override: TripSimulationOverride): void {
    parseTimezoneAwareTimestamp(override.lastUpdateAt, "lastUpdateAt");
    this.tripOverrides.set(tripId, override);
  }

  getTripSimulation(tripId: string): TripSimulationOverride | undefined {
    return this.tripOverrides.get(tripId);
  }

  clearTripSimulation(tripId: string): void {
    this.tripOverrides.delete(tripId);
  }

  getFeedReading(query: FeedQuery): SimulatedFeedReading {
    const nowMs = resolveNowTimestamp(query.now);
    const nowIso = new Date(nowMs).toISOString();
    const tripOverride = query.tripId ? this.tripOverrides.get(query.tripId) : undefined;

    const preset = query.scenarioId
      ? SCENARIO_PRESETS.find((item) => item.id === query.scenarioId)
      : query.tripId
        ? undefined
        : SCENARIO_PRESETS.find(
            (item) =>
              item.journey.leg1.serviceId === query.leg1ServiceId &&
              item.journey.leg2.serviceId === query.leg2ServiceId
          );

    const lastUpdateAt =
      query.lastUpdateAtOverride ??
      tripOverride?.lastUpdateAt ??
      query.persistedLastUpdateAt ??
      preset?.lastUpdateAt ??
      new Date(nowMs - 2 * 60_000).toISOString();

    const lastUpdateMs = parseTimezoneAwareTimestamp(lastUpdateAt, "lastUpdateAt");
    const dataAgeMin = Math.max(0, minutesBetween(nowMs, lastUpdateMs));
    const isStale = dataAgeMin >= STALE_DATA_THRESHOLD_MINUTES;

    const legMetrics =
      query.leg1Origin && query.leg1Destination
        ? estimateLegMetrics(query.leg1Origin, query.leg1Destination, { fogAffected: true })
        : null;

    const leg1DelayMin =
      tripOverride?.delayMin ??
      (query.preferPersistedState ? query.fallbackDelayMin : undefined) ??
      preset?.journey.leg1.estimatedDelayMin ??
      query.fallbackDelayMin ??
      (legMetrics
        ? Math.max(2, Math.round(legMetrics.fogDelayEstimateMin * 0.25))
        : computeDeterministicServiceDelay(query.leg1ServiceId));

    const leg2DelayMin =
      tripOverride?.leg2DelayMin ?? preset?.journey.leg2.estimatedDelayMin ?? 0;

    const sourceLabel = legMetrics
      ? `Simulated Rail Telemetry (${legMetrics.railDistanceKm} km est., ${legMetrics.assumedSpeedKmph} km/h fog)`
      : "Simulated Rail Telemetry (Demo Fixture)";

    return {
      leg1DelayMin,
      leg2DelayMin,
      lastUpdateAt: new Date(lastUpdateMs).toISOString(),
      dataSource: {
        mode: "DEMO_SIMULATED",
        label: sourceLabel,
        lastUpdateAt: new Date(lastUpdateMs).toISOString(),
        fetchedAt: nowIso,
        dataAgeMin,
        isStale
      }
    };
  }
}
