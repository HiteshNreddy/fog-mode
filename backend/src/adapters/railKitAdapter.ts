import {
  configure as sdkConfigure,
  getTrainInfo as sdkGetTrainInfo,
  liveAtStation as sdkLiveAtStation,
  searchTrainBetweenStations as sdkSearchTrainBetweenStations,
  trackTrain as sdkTrackTrain
} from "railkit";
import { parseTimezoneAwareTimestamp } from "../core/riskEngine.js";

const MS_PER_MINUTE = 60_000;
const IST_OFFSET_MS = 330 * MS_PER_MINUTE;
const FIVE_DIGIT_TRAIN_REGEX = /^\d{5}$/;
const DEFAULT_CACHE_TTL_MS = 5 * MS_PER_MINUTE;
const DEFAULT_TIMEOUT_MS = 3500;
const DEFAULT_MAX_MONTHLY_CALLS = 40;

export interface RailKitSdkClient {
  readonly configure: (apiKey: string) => void;
  readonly trackTrain: (trainNumber: string, date: string) => Promise<unknown>;
  readonly searchTrainBetweenStations: (
    fromStnCode: string,
    toStnCode: string,
    date?: string
  ) => Promise<unknown>;
  readonly getTrainInfo?: (trainNumber: string) => Promise<unknown>;
  readonly liveAtStation?: (stationCode: string, hours?: 2 | 4 | 8) => Promise<unknown>;
}

const DEFAULT_SDK_CLIENT: RailKitSdkClient = {
  configure: sdkConfigure,
  trackTrain: sdkTrackTrain,
  searchTrainBetweenStations: sdkSearchTrainBetweenStations,
  getTrainInfo: sdkGetTrainInfo,
  liveAtStation: sdkLiveAtStation
};

export type RailKitFallbackReason =
  | "MISSING_API_KEY"
  | "NON_FIVE_DIGIT_ID"
  | "QUOTA_GUARD_REACHED"
  | "TIMEOUT"
  | "HTTP_ERROR"
  | "MISSING_LAST_UPDATE"
  | "SDK_ERROR";

export interface LiveTrainStatusSuccess {
  readonly ok: true;
  readonly trainNumber: string;
  readonly delayMin: number;
  readonly lastUpdateAt: string;
  readonly platform?: string;
  readonly nextHalt?: string;
  readonly eta?: string;
  readonly fromCache: boolean;
}

export interface LiveTrainStatusFallback {
  readonly ok: false;
  readonly reason: RailKitFallbackReason;
  readonly statusCode?: number;
  readonly detail: string;
}

export type LiveTrainStatusResult = LiveTrainStatusSuccess | LiveTrainStatusFallback;

export interface TrainsBetweenCandidate {
  readonly serviceId: string;
  readonly lineName: string;
  readonly origin: string;
  readonly destination: string;
  readonly departureTime?: string;
  readonly arrivalTime?: string;
  readonly platform?: string;
}

export type TrainsBetweenResult =
  | {
      readonly ok: true;
      readonly trains: readonly TrainsBetweenCandidate[];
      readonly fromCache: boolean;
    }
  | {
      readonly ok: false;
      readonly reason: RailKitFallbackReason;
      readonly statusCode?: number;
      readonly detail: string;
    };

export interface RailKitAdapterOptions {
  readonly env?: NodeJS.ProcessEnv;
  readonly sdk?: RailKitSdkClient;
  readonly clock?: () => Date;
  readonly cacheTtlMs?: number;
  readonly timeoutMs?: number;
  readonly maxMonthlyCalls?: number;
}

interface CacheEntry<T> {
  readonly expiresAtMs: number;
  readonly value: T;
}

export function isFiveDigitTrainNumber(trainNumber: string): boolean {
  return FIVE_DIGIT_TRAIN_REGEX.test(trainNumber.trim());
}

/**
 * Formats an epoch timestamp as `DD-MM-YYYY` in Asia/Kolkata (IST) for RailKit `trackTrain`.
 */
export function formatIstDdMmYyyy(nowMs: number): string {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = ist.getUTCFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function getIstMonthKey(nowMs: number): string {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

/**
 * Normalizes a RailKit observation timestamp into a strict timezone-aware ISO-8601 string.
 * Returns null when missing or unparseable so callers never fabricate live timestamps.
 */
export function normalizeRailKitTimestamp(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Already timezone-aware ISO-8601
  try {
    const ms = parseTimezoneAwareTimestamp(trimmed, "lastUpdate");
    return new Date(ms).toISOString();
  } catch {
    // Try parsing common IST formats like "2026-12-18 14:30:00" or "2026-12-18T14:30:00"
  }

  const naiveMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (naiveMatch) {
    const [, y, m, d, hh, mm, ss] = naiveMatch;
    const istIso = `${y}-${m}-${d}T${hh}:${mm}:${ss ?? "00"}+05:30`;
    try {
      parseTimezoneAwareTimestamp(istIso, "lastUpdate");
      return istIso;
    } catch {
      return null;
    }
  }

  return null;
}

function extractStatusCode(payloadOrError: unknown): number | undefined {
  if (!payloadOrError || typeof payloadOrError !== "object") {
    return undefined;
  }
  const rec = payloadOrError as Record<string, unknown>;
  const direct = rec.statusCode ?? rec.status;
  if (typeof direct === "number" && Number.isFinite(direct)) {
    return direct;
  }
  if (rec.response && typeof rec.response === "object") {
    const nested = (rec.response as Record<string, unknown>).status;
    if (typeof nested === "number" && Number.isFinite(nested)) {
      return nested;
    }
  }
  return undefined;
}

function resolveMaxMonthlyCalls(env: NodeJS.ProcessEnv, explicit?: number): number {
  if (explicit !== undefined && Number.isFinite(explicit) && explicit >= 0) {
    return Math.floor(explicit);
  }
  const raw = env.RAILKIT_MAX_MONTHLY_CALLS?.trim();
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return Math.floor(parsed);
    }
  }
  return DEFAULT_MAX_MONTHLY_CALLS;
}

function parseDelayMin(data: Record<string, unknown>): number {
  const candidates = [
    data.delayMin,
    data.delayMinutes,
    data.delay,
    data.lateByMin,
    data.currentDelayMin
  ];
  for (const val of candidates) {
    if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
      return Math.round(val);
    }
    if (typeof val === "string" && val.trim().length > 0) {
      const parsed = Number(val.trim());
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.round(parsed);
      }
    }
  }
  return 0;
}

export class RailKitAdapter {
  private readonly env: NodeJS.ProcessEnv;
  private readonly sdk: RailKitSdkClient;
  private readonly clock: () => Date;
  private readonly cacheTtlMs: number;
  private readonly timeoutMs: number;
  private readonly maxMonthlyCalls: number;

  private configuredKey: string | null = null;
  private monthlyMonthKey = "";
  private monthlyCallCount = 0;
  private readonly statusCache = new Map<string, CacheEntry<LiveTrainStatusSuccess>>();
  private readonly betweenCache = new Map<string, CacheEntry<readonly TrainsBetweenCandidate[]>>();

  constructor(options: RailKitAdapterOptions = {}) {
    this.env = options.env ?? process.env;
    this.sdk = options.sdk ?? DEFAULT_SDK_CLIENT;
    this.clock = options.clock ?? (() => new Date());
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxMonthlyCalls = resolveMaxMonthlyCalls(this.env, options.maxMonthlyCalls);
  }

  isEnabled(): boolean {
    return Boolean(this.env.RAILKIT_API_KEY?.trim());
  }

  getQuotaStats(): {
    readonly monthKey: string;
    readonly callsUsed: number;
    readonly maxMonthlyCalls: number;
  } {
    const nowMs = this.clock().getTime();
    this.syncMonthWindow(nowMs);
    return {
      monthKey: this.monthlyMonthKey,
      callsUsed: this.monthlyCallCount,
      maxMonthlyCalls: this.maxMonthlyCalls
    };
  }

  private syncMonthWindow(nowMs: number): void {
    const currentMonth = getIstMonthKey(nowMs);
    if (this.monthlyMonthKey !== currentMonth) {
      this.monthlyMonthKey = currentMonth;
      this.monthlyCallCount = 0;
    }
  }

  private ensureConfigured(): string | null {
    const key = this.env.RAILKIT_API_KEY?.trim() ?? "";
    if (!key) {
      return null;
    }
    if (this.configuredKey !== key) {
      this.sdk.configure(key);
      this.configuredKey = key;
    }
    return key;
  }

  private async runWithTimeout<T>(fn: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        fn(),
        new Promise<T>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error("RAILKIT_TIMEOUT"));
          }, this.timeoutMs);
        })
      ]);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  async getLiveTrainStatus(
    trainNumber: string,
    dateOverride?: string
  ): Promise<LiveTrainStatusResult> {
    const trimmedTrain = trainNumber.trim();
    if (!isFiveDigitTrainNumber(trimmedTrain)) {
      return {
        ok: false,
        reason: "NON_FIVE_DIGIT_ID",
        detail: `Train ID '${trimmedTrain}' is not a 5-digit Indian Railways number.`
      };
    }

    const key = this.ensureConfigured();
    if (!key) {
      return {
        ok: false,
        reason: "MISSING_API_KEY",
        detail: "RAILKIT_API_KEY is not configured."
      };
    }

    const nowMs = this.clock().getTime();
    const ddMmYyyy = dateOverride?.trim() || formatIstDdMmYyyy(nowMs);
    const cacheKey = `track:${trimmedTrain}:${ddMmYyyy}`;

    const cached = this.statusCache.get(cacheKey);
    if (cached && cached.expiresAtMs > nowMs) {
      return { ...cached.value, fromCache: true };
    }

    this.syncMonthWindow(nowMs);
    if (this.monthlyCallCount >= this.maxMonthlyCalls) {
      return {
        ok: false,
        reason: "QUOTA_GUARD_REACHED",
        detail: `Monthly RailKit quota guard (${this.maxMonthlyCalls}) reached for ${this.monthlyMonthKey}.`
      };
    }

    this.monthlyCallCount += 1;

    try {
      const raw = await this.runWithTimeout(() => this.sdk.trackTrain(trimmedTrain, ddMmYyyy));
      if (!raw || typeof raw !== "object") {
        return {
          ok: false,
          reason: "SDK_ERROR",
          detail: "RailKit returned an empty response."
        };
      }

      const rawRec = raw as Record<string, unknown>;
      const statusCode = extractStatusCode(rawRec);
      if (rawRec.success === false || (statusCode !== undefined && statusCode >= 400)) {
        return {
          ok: false,
          reason: "HTTP_ERROR",
          ...(statusCode !== undefined ? { statusCode } : {}),
          detail:
            typeof rawRec.error === "string"
              ? rawRec.error
              : `RailKit returned status ${statusCode ?? "error"}.`
        };
      }

      const data =
        rawRec.data && typeof rawRec.data === "object"
          ? (rawRec.data as Record<string, unknown>)
          : rawRec;

      const lastUpdateAt = normalizeRailKitTimestamp(
        data.lastUpdate ?? data.lastUpdated ?? data.updatedAt ?? data.timestamp
      );
      if (!lastUpdateAt) {
        return {
          ok: false,
          reason: "MISSING_LAST_UPDATE",
          detail: "RailKit response did not include a valid lastUpdate timestamp."
        };
      }

      const result: LiveTrainStatusSuccess = {
        ok: true,
        trainNumber: trimmedTrain,
        delayMin: parseDelayMin(data),
        lastUpdateAt,
        ...(typeof data.platform === "string" && data.platform.trim()
          ? { platform: data.platform.trim() }
          : {}),
        ...(typeof data.nextHalt === "string" && data.nextHalt.trim()
          ? { nextHalt: data.nextHalt.trim() }
          : {}),
        ...(typeof data.eta === "string" && data.eta.trim() ? { eta: data.eta.trim() } : {}),
        fromCache: false
      };

      this.statusCache.set(cacheKey, {
        expiresAtMs: nowMs + this.cacheTtlMs,
        value: result
      });

      return result;
    } catch (error) {
      const isTimeout = error instanceof Error && error.message === "RAILKIT_TIMEOUT";
      const statusCode = extractStatusCode(error);
      return {
        ok: false,
        reason: isTimeout ? "TIMEOUT" : statusCode !== undefined ? "HTTP_ERROR" : "SDK_ERROR",
        ...(statusCode !== undefined ? { statusCode } : {}),
        detail: error instanceof Error ? error.message : "RailKit SDK call failed."
      };
    }
  }

  async getTrainsBetween(
    fromCode: string,
    toCode: string,
    dateOverride?: string
  ): Promise<TrainsBetweenResult> {
    const key = this.ensureConfigured();
    if (!key) {
      return {
        ok: false,
        reason: "MISSING_API_KEY",
        detail: "RAILKIT_API_KEY is not configured."
      };
    }

    const from = fromCode.trim().toUpperCase();
    const to = toCode.trim().toUpperCase();
    const nowMs = this.clock().getTime();
    const ddMmYyyy = dateOverride?.trim() || formatIstDdMmYyyy(nowMs);
    const cacheKey = `between:${from}:${to}:${ddMmYyyy}`;

    const cached = this.betweenCache.get(cacheKey);
    if (cached && cached.expiresAtMs > nowMs) {
      return { ok: true, trains: cached.value, fromCache: true };
    }

    this.syncMonthWindow(nowMs);
    if (this.monthlyCallCount >= this.maxMonthlyCalls) {
      return {
        ok: false,
        reason: "QUOTA_GUARD_REACHED",
        detail: `Monthly RailKit quota guard (${this.maxMonthlyCalls}) reached for ${this.monthlyMonthKey}.`
      };
    }

    this.monthlyCallCount += 1;

    try {
      const raw = await this.runWithTimeout(() =>
        this.sdk.searchTrainBetweenStations(from, to, ddMmYyyy)
      );
      if (!raw || typeof raw !== "object") {
        return { ok: false, reason: "SDK_ERROR", detail: "Empty response from RailKit." };
      }

      const rawRec = raw as Record<string, unknown>;
      const statusCode = extractStatusCode(rawRec);
      if (rawRec.success === false || (statusCode !== undefined && statusCode >= 400)) {
        return {
          ok: false,
          reason: "HTTP_ERROR",
          ...(statusCode !== undefined ? { statusCode } : {}),
          detail:
            typeof rawRec.error === "string"
              ? rawRec.error
              : `RailKit returned status ${statusCode ?? "error"}.`
        };
      }

      const listRaw = Array.isArray(rawRec.data)
        ? rawRec.data
        : Array.isArray(rawRec.trains)
          ? rawRec.trains
          : [];

      const trains: TrainsBetweenCandidate[] = [];
      for (const item of listRaw) {
        if (!item || typeof item !== "object") {
          continue;
        }
        const entry = item as Record<string, unknown>;
        const serviceId = String(entry.trainNumber ?? entry.train_number ?? entry.number ?? "").trim();
        const lineName = String(entry.trainName ?? entry.train_name ?? entry.name ?? "").trim();
        if (!serviceId || !lineName) {
          continue;
        }
        trains.push({
          serviceId,
          lineName,
          origin: String(entry.fromStationName ?? entry.from ?? from),
          destination: String(entry.toStationName ?? entry.to ?? to),
          ...(typeof entry.departureTime === "string" ? { departureTime: entry.departureTime } : {}),
          ...(typeof entry.arrivalTime === "string" ? { arrivalTime: entry.arrivalTime } : {}),
          ...(typeof entry.platform === "string" ? { platform: entry.platform } : {})
        });
      }

      this.betweenCache.set(cacheKey, {
        expiresAtMs: nowMs + this.cacheTtlMs,
        value: trains
      });

      return { ok: true, trains, fromCache: false };
    } catch (error) {
      const isTimeout = error instanceof Error && error.message === "RAILKIT_TIMEOUT";
      const statusCode = extractStatusCode(error);
      return {
        ok: false,
        reason: isTimeout ? "TIMEOUT" : statusCode !== undefined ? "HTTP_ERROR" : "SDK_ERROR",
        ...(statusCode !== undefined ? { statusCode } : {}),
        detail: error instanceof Error ? error.message : "RailKit SDK call failed."
      };
    }
  }
}
