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

function tryParseTimestampMs(iso: string, fieldName: string): number | null {
  try {
    return parseTimezoneAwareTimestamp(iso, fieldName);
  } catch {
    return null;
  }
}

function buildValidatedCandidateTimes(
  istDateKey: string,
  departureTime: string | undefined,
  arrivalTime: string | undefined
): { readonly scheduledDeparture: string; readonly scheduledArrival: string } | null {
  if (!departureTime?.trim() || !arrivalTime?.trim()) {
    return null;
  }

  const depIso = buildIsoFromIstDateAndTime(istDateKey, departureTime);
  if (!depIso) {
    return null;
  }
  const depMs = tryParseTimestampMs(depIso, "candidate.departureTime");
  if (depMs === null) {
    return null;
  }

  let arrIso = buildIsoFromIstDateAndTime(istDateKey, arrivalTime);
  if (!arrIso) {
    return null;
  }
  let arrMs = tryParseTimestampMs(arrIso, "candidate.arrivalTime");
  if (arrMs === null) {
    return null;
  }

  if (arrMs <= depMs) {
    const nextDayDateKey = toIstDateKey(depMs + 24 * 60 * MS_PER_MINUTE);
    arrIso = buildIsoFromIstDateAndTime(nextDayDateKey, arrivalTime);
    if (!arrIso) {
      return null;
    }
    arrMs = tryParseTimestampMs(arrIso, "candidate.arrivalTime");
    if (arrMs === null || arrMs <= depMs) {
      return null;
    }
  }

  return {
    scheduledDeparture: depIso,
    scheduledArrival: arrIso
  };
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

    const skipReason: string | null = !this.adapter.isEnabled()
      ? "MISSING_API_KEY"
      : query.scenarioId
        ? "SCENARIO_PRESET"
        : query.lastUpdateAtOverride || query.preferPersistedState || hasTripOverride
          ? "SIMULATION_OVERRIDE"
          : !isFiveDigitTrainNumber(query.leg1ServiceId)
            ? "NON_FIVE_DIGIT_ID"
            : null;

    if (skipReason !== null) {
      const fallback = this.simulatedProvider.getFeedReading(query);
      if (skipReason === "MISSING_API_KEY" || skipReason === "NON_FIVE_DIGIT_ID") {
        return {
          ...fallback,
          dataSource: {
            ...fallback.dataSource,
            label: `${fallback.dataSource.label} [fallback: ${skipReason}]`
          }
        };
      }
      return fallback;
    }

    const live = await this.adapter.getLiveTrainStatus(query.leg1ServiceId);
    if (!live.ok) {
      console.info(
        JSON.stringify({
          event: "fog_mode_live_feed_fallback",
          source: "DEMO_SIMULATED",
          serviceId: query.leg1ServiceId,
          reason: live.reason
        })
      );
      const fallback = this.simulatedProvider.getFeedReading(query);
      return {
        ...fallback,
        dataSource: {
          ...fallback.dataSource,
          label: `${fallback.dataSource.label} [fallback: ${live.reason}]`
        }
      };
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
      const validatedTimes = buildValidatedCandidateTimes(
        istDateKey,
        candidate.departureTime,
        candidate.arrivalTime
      );
      if (!validatedTimes) {
        continue;
      }

      services.push({
        serviceId: candidate.serviceId,
        lineName: candidate.lineName,
        origin: query.origin,
        destination: query.destination,
        scheduledDeparture: validatedTimes.scheduledDeparture,
        scheduledArrival: validatedTimes.scheduledArrival,
        ...(candidate.platform ? { platform: candidate.platform } : {}),
        dataMode: "LIVE_RAILKIT"
      });
    }

    const source = services.length > 0 ? "LIVE_RAILKIT" : "DEMO_SIMULATED";

    console.info(
      JSON.stringify({
        event: "fog_mode_backup_trains_fetched",
        source,
        fromCode,
        toCode,
        candidateCount: services.length,
        fromCache: res.fromCache
      })
    );

    return { source, services };
  }
}
