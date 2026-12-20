import type { DataSourceMetadata } from "@fog-mode/shared";
import {
  minutesBetween,
  parseTimezoneAwareTimestamp,
  resolveNowTimestamp,
  STALE_DATA_THRESHOLD_MINUTES
} from "../core/riskEngine.js";
import type { FeedProvider, FeedQuery, FeedReading } from "./feedProvider.js";

export interface LiveDelayObservation {
  readonly delayMin: number;
  readonly observedAt: string;
}

export type LiveDelayFetcher = (serviceId: string) => Promise<LiveDelayObservation>;

export interface LiveFeedProviderOptions {
  readonly fetchDelay: LiveDelayFetcher;
  readonly label?: string;
}

/**
 * Skeleton/proof-of-concept adapter demonstrating how a real telemetry feed
 * (e.g. GTFS-Realtime TripUpdates or an Indian Railways status API) plugs into
 * the `FeedProvider` seam without coupling core risk logic to any vendor SDK.
 *
 * Off by default: the shipped Fog Mode demo uses `SimulatedFeedProvider`
 * (`DEMO_SIMULATED`) exclusively. Enable only by setting `FEED_BACKEND=live`
 * AND injecting a concrete `fetchDelay` implementation.
 */
export class LiveFeedProvider implements FeedProvider {
  private readonly fetchDelay: LiveDelayFetcher;
  private readonly label: string;

  constructor(options: LiveFeedProviderOptions) {
    if (typeof options.fetchDelay !== "function") {
      throw new Error("LiveFeedProvider requires a fetchDelay function.");
    }
    this.fetchDelay = options.fetchDelay;
    this.label = options.label ?? "Live Rail Telemetry Feed (Injected Adapter)";
  }

  async getFeedReading(query: FeedQuery): Promise<FeedReading> {
    const nowMs = resolveNowTimestamp(query.now);
    const nowIso = new Date(nowMs).toISOString();

    const leg1Obs = await this.fetchDelay(query.leg1ServiceId);
    const observedMs = parseTimezoneAwareTimestamp(leg1Obs.observedAt, "observedAt");
    const observedIso = new Date(observedMs).toISOString();

    const dataAgeMin = Math.max(0, minutesBetween(nowMs, observedMs));
    const isStale = dataAgeMin >= STALE_DATA_THRESHOLD_MINUTES;

    const dataSource: DataSourceMetadata = {
      mode: "LIVE",
      label: this.label,
      lastUpdateAt: observedIso,
      fetchedAt: nowIso,
      dataAgeMin,
      isStale
    };

    return {
      leg1DelayMin: Math.max(0, leg1Obs.delayMin),
      leg2DelayMin: 0,
      lastUpdateAt: observedIso,
      dataSource
    };
  }
}
