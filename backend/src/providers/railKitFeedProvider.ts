import type { TimetableService } from "@fog-mode/shared";
import {
  formatIstDdMmYyyy,
  isFiveDigitTrainNumber,
  RailKitAdapter,
  type RailKitAdapterOptions
} from "../adapters/railKitAdapter.js";
import {
  minutesBetween,
  parseTimezoneAwareTimestamp,
  resolveNowTimestamp,
  STALE_DATA_THRESHOLD_MINUTES
} from "../core/riskEngine.js";
import { resolveStationCode } from "../data/stationCodes.js";
import type {
  BackupServicesQuery,
  BackupServicesResult,
  FeedProvider,
  FeedQuery,
  FeedReading
} from "./feedProvider.js";
import { SimulatedFeedProvider, type TripSimulationOverride } from "./simulatedFeed.js";

const MS_PER_MINUTE = 60_000;
const IST_OFFSET_MS = 330 * MS_PER_MINUTE;
const HH_MM_REGEX = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

function toIstDateKey(ms: number): string {
  const ist = new Date(ms + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildIsoFromIstDateAndTime(dateKey: string, timeStr: string): string | null {
  const match = HH_MM_REGEX.exec(timeStr.trim());
  if (!match) {
    return null;
  }
  return `${dateKey}T${match[1]}:${match[2]}:${match[3] ?? "00"}+05:30`;
}

export interface RailKitFeedProviderOptions extends RailKitAdapterOptions {
  readonly simulatedProvider?: SimulatedFeedProvider;
  readonly adapter?: RailKitAdapter;
}

/**
 * Quota-safe composite FeedProvider:
 * - Uses RailKit live running status (`LIVE_RAILKIT`) only when `RAILKIT_API_KEY` is set,
 *   the train ID is a 5-digit Indian Railways number, no scenario/override is active, and
 *   no simulated delay override has been applied.
 * - Falls back cleanly to `SimulatedFeedProvider` (`DEMO_SIMULATED`) on any error,
 *   missing key, quota limit, or synthetic `FM-*` ID.
 */
export class RailKitFeedProvider implements FeedProvider {
  private readonly simulatedProvider: SimulatedFeedProvider;
  private readonly adapter: RailKitAdapter;

  constructor(options: RailKitFeedProviderOptions = {}) {
    this.simulatedProvider = options.simulatedProvider ?? new SimulatedFeedProvider();
    this.adapter = options.adapter ?? new RailKitAdapter(options);
  }

  setTripSimulation(tripId: string, override: TripSimulationOverride): void {
    this.simulatedProvider.setTripSimulation(tripId, override);
  }

  getTripSimulation(tripId: string): TripSimulationOverride | undefined {
    return this.simulatedProvider.getTripSimulation(tripId);
  }

  clearTripSimulation(tripId: string): void {
    this.simulatedProvider.clearTripSimulation(tripId);
  }

  getAdapter(): RailKitAdapter {
    return this.adapter;
  }

  async getFeedReading(query: FeedQuery): Promise<FeedReading> {
    const hasTripOverride = query.tripId
      ? this.simulatedProvider.getTripSimulation(query.tripId) !== undefined
      : false;

    const shouldTryLive =
      this.adapter.isEnabled() &&
      !query.scenarioId &&
      !query.lastUpdateAtOverride &&
      !query.preferPersistedState &&
      !hasTripOverride &&
      isFiveDigitTrainNumber(query.leg1ServiceId);

    if (!shouldTryLive) {
      return this.simulatedProvider.getFeedReading(query);
    }

    const live = await this.adapter.getLiveTrainStatus(query.leg1ServiceId);
    if (!live.ok) {
      return this.simulatedProvider.getFeedReading(query);
    }

    const nowMs = resolveNowTimestamp(query.now);
    const nowIso = new Date(nowMs).toISOString();
    const lastUpdateMs = parseTimezoneAwareTimestamp(live.lastUpdateAt, "lastUpdateAt");
    const dataAgeMin = Math.max(0, minutesBetween(nowMs, lastUpdateMs));

    return {
      leg1DelayMin: live.delayMin,
      leg2DelayMin: 0,
      lastUpdateAt: live.lastUpdateAt,
      dataSource: {
        mode: "LIVE_RAILKIT",
        label: "RailKit Live Running Status",
        lastUpdateAt: live.lastUpdateAt,
        fetchedAt: nowIso,
        dataAgeMin,
        isStale: dataAgeMin >= STALE_DATA_THRESHOLD_MINUTES
      }
    };
  }

  async getBackupServices(query: BackupServicesQuery): Promise<BackupServicesResult> {
    if (!this.adapter.isEnabled()) {
      return { source: "DEMO_SIMULATED", services: [] };
    }

    const fromCode = resolveStationCode(query.origin);
    const toCode = resolveStationCode(query.destination);
    if (!fromCode || !toCode) {
      console.info(
        JSON.stringify({
          event: "fog_mode_backup_trains_fallback",
          source: "DEMO_SIMULATED",
          reason: "UNMAPPED_STATION_CODE"
        })
      );
      return { source: "DEMO_SIMULATED", services: [] };
    }

    const leg2Ms = parseTimezoneAwareTimestamp(query.leg2ScheduledTime, "leg2.scheduledTime");
    const istDateKey = toIstDateKey(leg2Ms);
    const ddMmYyyy = formatIstDdMmYyyy(leg2Ms);

    const res = await this.adapter.getTrainsBetween(fromCode, toCode, ddMmYyyy);
    if (!res.ok) {
      console.info(
        JSON.stringify({
          event: "fog_mode_backup_trains_fallback",
          source: "DEMO_SIMULATED",
          reason: res.reason,
          fromCode,
          toCode
        })
      );
      return { source: "DEMO_SIMULATED", services: [] };
    }

    const services: TimetableService[] = [];
    for (const candidate of res.trains) {
      if (!candidate.departureTime) {
        continue;
      }
      const depIso = buildIsoFromIstDateAndTime(istDateKey, candidate.departureTime);
      if (!depIso) {
        continue;
      }
      const depMs = parseTimezoneAwareTimestamp(depIso, "candidate.departureTime");
      let arrIso = candidate.arrivalTime
        ? buildIsoFromIstDateAndTime(istDateKey, candidate.arrivalTime)
        : null;
      if (arrIso) {
        const arrMs = parseTimezoneAwareTimestamp(arrIso, "candidate.arrivalTime");
        if (arrMs <= depMs) {
          arrIso = buildIsoFromIstDateAndTime(
            toIstDateKey(depMs + 24 * 60 * MS_PER_MINUTE),
            candidate.arrivalTime!
          );
        }
      }

      services.push({
        serviceId: candidate.serviceId,
        lineName: candidate.lineName,
        origin: query.origin,
        destination: query.destination,
        scheduledDeparture: depIso,
        scheduledArrival: arrIso ?? new Date(depMs + 180 * MS_PER_MINUTE).toISOString(),
        ...(candidate.platform ? { platform: candidate.platform } : {}),
        dataMode: "LIVE_RAILKIT"
      });
    }

    console.info(
      JSON.stringify({
        event: "fog_mode_backup_trains_fetched",
        source: "LIVE_RAILKIT",
        fromCode,
        toCode,
        candidateCount: services.length,
        fromCache: res.fromCache
      })
    );

    return { source: "LIVE_RAILKIT", services };
  }
}
