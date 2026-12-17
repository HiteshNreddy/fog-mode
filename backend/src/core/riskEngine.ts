import type {
  JourneyInput,
  PlatformRelation,
  RiskMarginBreakdown,
  RiskReason,
  RiskState
} from "@fog-mode/shared";

const MS_PER_MINUTE = 60_000;
const ISO_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

export const PLATFORM_BUFFER_MINUTES: Readonly<Record<PlatformRelation, number>> = {
  same: 3,
  different: 8,
  unknown: 10
};

export const STALE_DATA_THRESHOLD_MINUTES = 6;

export class RiskValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RiskValidationError";
  }
}

export interface EvaluateConnectionInput {
  readonly journey: JourneyInput;
  readonly currentDelayMin?: number;
  readonly lastUpdateAt: string;
  readonly now: string | Date;
}

export interface CoreRiskEvaluation {
  readonly state: RiskState;
  readonly summary: string;
  readonly margins: RiskMarginBreakdown;
  readonly reasons: readonly RiskReason[];
  readonly isStale: boolean;
}

/**
 * Parses an ISO-8601 timestamp that explicitly carries a timezone offset (`Z` or `±HH:MM`)
 * and rejects naive strings or rolled-over calendar dates.
 */
export function parseTimezoneAwareTimestamp(value: string, fieldName: string): number {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new RiskValidationError(`${fieldName} must be a non-empty ISO-8601 timestamp.`);
  }

  const trimmed = value.trim();
  const match = ISO_TZ_REGEX.exec(trimmed);
  if (!match) {
    throw new RiskValidationError(
      `${fieldName} must be a timezone-aware ISO-8601 timestamp (e.g. 2026-12-17T08:30:00Z or +05:30).`
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;
  const ms = match[7] ? Number(match[7].padEnd(3, "0")) : 0;
  const tzToken = match[8]!;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    throw new RiskValidationError(`${fieldName} contains out-of-range calendar or clock values.`);
  }

  const localAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const check = new Date(localAsUtcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new RiskValidationError(`${fieldName} is not a valid calendar date.`);
  }

  if (tzToken === "Z") {
    return localAsUtcMs;
  }

  const sign = match[9] === "-" ? -1 : 1;
  const offsetHours = Number(match[10]);
  const offsetMinutes = Number(match[11]);
  if (offsetHours > 23 || offsetMinutes > 59) {
    throw new RiskValidationError(`${fieldName} contains an invalid timezone offset.`);
  }

  const offsetMs = sign * (offsetHours * 60 + offsetMinutes) * MS_PER_MINUTE;
  return localAsUtcMs - offsetMs;
}

export function resolveNowTimestamp(now: string | Date): number {
  if (now instanceof Date) {
    const ms = now.getTime();
    if (!Number.isFinite(ms)) {
      throw new RiskValidationError("now must be a valid Date.");
    }
    return ms;
  }
  return parseTimezoneAwareTimestamp(now, "now");
}

export function minutesBetween(laterMs: number, earlierMs: number): number {
  const diff = (laterMs - earlierMs) / MS_PER_MINUTE;
  return Math.round(diff * 100) / 100;
}

export function resolvePlatformTransfer(
  platform1: string | undefined,
  platform2: string | undefined
): { readonly relation: PlatformRelation; readonly bufferMin: number } {
  const p1 = platform1?.trim();
  const p2 = platform2?.trim();

  if (!p1 || !p2) {
    return { relation: "unknown", bufferMin: PLATFORM_BUFFER_MINUTES.unknown };
  }

  const relation: PlatformRelation = p1.toLowerCase() === p2.toLowerCase() ? "same" : "different";
  return { relation, bufferMin: PLATFORM_BUFFER_MINUTES[relation] };
}

function assertNonEmptyText(value: string, fieldName: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new RiskValidationError(`${fieldName} must be a non-empty string.`);
  }
}

function assertNonNegativeFinite(value: number, fieldName: string): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new RiskValidationError(`${fieldName} must be a finite number >= 0.`);
  }
}

function validateJourney(journey: JourneyInput, currentDelayMin: number): {
  readonly arrival1Ms: number;
  readonly departure2Ms: number;
} {
  if (!journey || !journey.leg1 || !journey.leg2) {
    throw new RiskValidationError("journey.leg1 and journey.leg2 are required.");
  }

  const { leg1, leg2 } = journey;
  assertNonEmptyText(leg1.serviceId, "leg1.serviceId");
  assertNonEmptyText(leg1.lineName, "leg1.lineName");
  assertNonEmptyText(leg1.origin, "leg1.origin");
  assertNonEmptyText(leg1.destination, "leg1.destination");

  assertNonEmptyText(leg2.serviceId, "leg2.serviceId");
  assertNonEmptyText(leg2.lineName, "leg2.lineName");
  assertNonEmptyText(leg2.origin, "leg2.origin");
  assertNonEmptyText(leg2.destination, "leg2.destination");

  if (leg1.destination.trim().toLowerCase() !== leg2.origin.trim().toLowerCase()) {
    throw new RiskValidationError(
      `Transfer station mismatch: leg1.destination (${leg1.destination}) must match leg2.origin (${leg2.origin}).`
    );
  }

  assertNonNegativeFinite(journey.userBufferMin, "journey.userBufferMin");
  assertNonNegativeFinite(leg1.estimatedDelayMin, "leg1.estimatedDelayMin");
  assertNonNegativeFinite(leg2.estimatedDelayMin, "leg2.estimatedDelayMin");
  assertNonNegativeFinite(currentDelayMin, "currentDelayMin");

  const arrival1Ms = parseTimezoneAwareTimestamp(leg1.scheduledTime, "leg1.scheduledTime");
  const departure2Ms = parseTimezoneAwareTimestamp(leg2.scheduledTime, "leg2.scheduledTime");

  if (departure2Ms < arrival1Ms) {
    throw new RiskValidationError(
      "leg2.scheduledTime must not be earlier than leg1.scheduledTime."
    );
  }

  return { arrival1Ms, departure2Ms };
}

function classifyConnection(bestCaseSlackMin: number, worstCaseSlackMin: number): RiskState {
  if (bestCaseSlackMin <= 0) {
    return "MISSED";
  }
  if (worstCaseSlackMin <= 0) {
    return "AT_RISK";
  }
  return "SAFE";
}

function buildReasons(params: {
  readonly state: RiskState;
  readonly currentDelayMin: number;
  readonly platformRelation: PlatformRelation;
  readonly platformBufferMin: number;
  readonly userBufferMin: number;
  readonly transferNeededMin: number;
  readonly dataAgeMin: number;
  readonly uncertaintyMin: number;
  readonly slackMin: number;
  readonly bestCaseSlackMin: number;
  readonly worstCaseSlackMin: number;
  readonly isStale: boolean;
}): readonly RiskReason[] {
  const reasons: RiskReason[] = [
    {
      code: "TRANSFER_REQUIREMENT",
      title: "Transfer requirement",
      detail: `${params.transferNeededMin} min needed (${params.userBufferMin} min user buffer + ${params.platformBufferMin} min ${params.platformRelation} platform buffer).`
    },
    {
      code: "LEG1_DELAY",
      title: "Incoming train delay",
      detail:
        params.currentDelayMin === 0
          ? "Leg 1 is currently running on schedule (0 min delay)."
          : `Leg 1 carries an estimated +${params.currentDelayMin} min delay.`
    },
    {
      code: "DATA_UNCERTAINTY",
      title: params.isStale ? "Stale telemetry uncertainty" : "Telemetry freshness",
      detail: params.isStale
        ? `Last update is ${params.dataAgeMin} min old, expanding uncertainty to ±${params.uncertaintyMin} min.`
        : `Telemetry is ${params.dataAgeMin} min old (baseline ±${params.uncertaintyMin} min uncertainty).`
    }
  ];

  if (params.state === "MISSED") {
    reasons.push({
      code: "MISSED_CONNECTION",
      title: "Connection window missed",
      detail: `Nominal slack is ${params.slackMin} min; even best-case slack (${params.bestCaseSlackMin} min) is <= 0 min.`
    });
  } else if (params.state === "AT_RISK") {
    reasons.push({
      code: "CONNECTION_SLACK",
      title: "Tight or uncertain margin",
      detail: `Nominal slack is ${params.slackMin} min, but worst-case slack drops to ${params.worstCaseSlackMin} min under ±${params.uncertaintyMin} min uncertainty.`
    });
  } else {
    reasons.push({
      code: "CONNECTION_SLACK",
      title: "Comfortable margin",
      detail: `Nominal slack is ${params.slackMin} min, leaving ${params.worstCaseSlackMin} min even in the worst-case bound.`
    });
  }

  return reasons;
}

function buildSummary(
  state: RiskState,
  slackMin: number,
  worstCaseSlackMin: number,
  isStale: boolean
): string {
  if (state === "MISSED") {
    return `Connection likely missed (${slackMin} min nominal slack after transfer requirement).`;
  }
  if (state === "AT_RISK") {
    return isStale
      ? `Connection at risk due to stale data uncertainty (worst-case slack ${worstCaseSlackMin} min).`
      : `Connection at risk with narrow margin (worst-case slack ${worstCaseSlackMin} min).`;
  }
  return `Connection safe (${worstCaseSlackMin} min worst-case slack remaining).`;
}

export function evaluateConnectionRisk(input: EvaluateConnectionInput): CoreRiskEvaluation {
  const currentDelayMin = input.currentDelayMin ?? input.journey.leg1.estimatedDelayMin;
  const { arrival1Ms, departure2Ms } = validateJourney(input.journey, currentDelayMin);
  const nowMs = resolveNowTimestamp(input.now);
  const lastUpdateMs = parseTimezoneAwareTimestamp(input.lastUpdateAt, "lastUpdateAt");

  const { relation: platformRelation, bufferMin: platformBufferMin } = resolvePlatformTransfer(
    input.journey.leg1.platform,
    input.journey.leg2.platform
  );

  const transferNeededMin = input.journey.userBufferMin + platformBufferMin;
  const predictedArrivalMs = arrival1Ms + currentDelayMin * MS_PER_MINUTE;
  const dataAgeMin = Math.max(0, minutesBetween(nowMs, lastUpdateMs));
  const uncertaintyMin = 2 + Math.min(15, Math.floor(dataAgeMin / 3));

  const readyToBoardMs = predictedArrivalMs + transferNeededMin * MS_PER_MINUTE;
  const slackMin = minutesBetween(departure2Ms, readyToBoardMs);
  const bestCaseSlackMin = Math.round((slackMin + uncertaintyMin) * 100) / 100;
  const worstCaseSlackMin = Math.round((slackMin - uncertaintyMin) * 100) / 100;

  const state = classifyConnection(bestCaseSlackMin, worstCaseSlackMin);
  const isStale = dataAgeMin >= STALE_DATA_THRESHOLD_MINUTES;
  const predictedArrival1 = new Date(predictedArrivalMs).toISOString();

  const margins: RiskMarginBreakdown = {
    platformRelation,
    platformBufferMin,
    userBufferMin: input.journey.userBufferMin,
    transferNeededMin,
    predictedArrival1,
    dataAgeMin,
    uncertaintyMin,
    slackMin,
    bestCaseSlackMin,
    worstCaseSlackMin
  };

  const reasons = buildReasons({
    state,
    currentDelayMin,
    platformRelation,
    platformBufferMin,
    userBufferMin: input.journey.userBufferMin,
    transferNeededMin,
    dataAgeMin,
    uncertaintyMin,
    slackMin,
    bestCaseSlackMin,
    worstCaseSlackMin,
    isStale
  });

  return {
    state,
    summary: buildSummary(state, slackMin, worstCaseSlackMin, isStale),
    margins,
    reasons,
    isStale
  };
}
