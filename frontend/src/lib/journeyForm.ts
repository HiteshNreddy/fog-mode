import type {
  CreateTripRequest,
  JourneyInput,
  PlatformRelation,
  ScenarioPreset
} from "@fog-mode/shared";
import { t } from "../i18n";

const ISO_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MS_PER_MINUTE = 60_000;

export const INDIAN_CORRIDOR_SCENARIO: ScenarioPreset = {
  id: "indian-corridor-demo",
  title: "Indian Winter Corridor (Bengaluru → Mysuru → Mangaluru)",
  description:
    "Kaveri Express → Western Ghats Express via Mysuru Junction (starts SAFE with 1-minute-old DEMO_SIMULATED telemetry).",
  expectedState: "SAFE",
  now: "2026-12-17T06:25:00+05:30",
  lastUpdateAt: "2026-12-17T06:24:00+05:30",
  journey: {
    userBufferMin: 4,
    leg1: {
      serviceId: "FM-165",
      lineName: "Kaveri Express",
      origin: "Bengaluru City",
      destination: "Mysuru Junction",
      scheduledTime: "2026-12-17T06:30:00+05:30",
      estimatedDelayMin: 0,
      platform: "2"
    },
    leg2: {
      serviceId: "FM-268",
      lineName: "Western Ghats Express",
      origin: "Mysuru Junction",
      destination: "Mangaluru Central",
      scheduledTime: "2026-12-17T06:51:00+05:30",
      estimatedDelayMin: 0,
      platform: "4"
    }
  }
};

export interface JourneyFormValues {
  readonly selectedPresetId: string;
  readonly leg1Origin: string;
  readonly leg1Destination: string;
  readonly leg1ServiceId: string;
  readonly leg1LineName: string;
  readonly leg1ScheduledTime: string;
  readonly leg1EstimatedDelayMin: string;
  readonly leg1Platform: string;
  readonly leg2Origin: string;
  readonly leg2Destination: string;
  readonly leg2ServiceId: string;
  readonly leg2LineName: string;
  readonly leg2ScheduledTime: string;
  readonly leg2Platform: string;
  readonly userBufferMin: string;
  readonly platformRelation: PlatformRelation;
  readonly alertEmail: string;
}

export type JourneyFormField = keyof JourneyFormValues | "form";
export type JourneyFormErrors = Partial<Record<JourneyFormField, string>>;

export function parseTimezoneIsoMs(value: string): number | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  const trimmed = value.trim();
  const match = ISO_TZ_REGEX.exec(trimmed);
  if (!match) {
    return null;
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
    return null;
  }

  const localAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const check = new Date(localAsUtcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  if (tzToken === "Z") {
    return localAsUtcMs;
  }

  const sign = match[9] === "-" ? -1 : 1;
  const offsetHours = Number(match[10]);
  const offsetMinutes = Number(match[11]);
  if (offsetHours > 23 || offsetMinutes > 59) {
    return null;
  }

  return localAsUtcMs - sign * (offsetHours * 60 + offsetMinutes) * MS_PER_MINUTE;
}

export function inferPlatformRelation(
  platform1: string | undefined,
  platform2: string | undefined
): PlatformRelation {
  const p1 = platform1?.trim() ?? "";
  const p2 = platform2?.trim() ?? "";
  if (!p1 || !p2) {
    return "unknown";
  }
  return p1.toLowerCase() === p2.toLowerCase() ? "same" : "different";
}

export function journeyToFormValues(
  journey: JourneyInput,
  options?: { readonly selectedPresetId?: string; readonly alertEmail?: string }
): JourneyFormValues {
  const p1 = journey.leg1.platform ?? "";
  const p2 = journey.leg2.platform ?? "";
  return {
    selectedPresetId: options?.selectedPresetId ?? "",
    leg1Origin: journey.leg1.origin,
    leg1Destination: journey.leg1.destination,
    leg1ServiceId: journey.leg1.serviceId,
    leg1LineName: journey.leg1.lineName,
    leg1ScheduledTime: journey.leg1.scheduledTime,
    leg1EstimatedDelayMin: String(journey.leg1.estimatedDelayMin),
    leg1Platform: p1,
    leg2Origin: journey.leg2.origin,
    leg2Destination: journey.leg2.destination,
    leg2ServiceId: journey.leg2.serviceId,
    leg2LineName: journey.leg2.lineName,
    leg2ScheduledTime: journey.leg2.scheduledTime,
    leg2Platform: p2,
    userBufferMin: String(journey.userBufferMin),
    platformRelation: inferPlatformRelation(p1, p2),
    alertEmail: options?.alertEmail ?? ""
  };
}

export function scenarioToFormValues(
  scenario: ScenarioPreset,
  existingAlertEmail = ""
): JourneyFormValues {
  return journeyToFormValues(scenario.journey, {
    selectedPresetId: scenario.id,
    alertEmail: existingAlertEmail
  });
}

export function validateJourneyForm(values: JourneyFormValues): JourneyFormErrors {
  const errors: JourneyFormErrors = {};

  if (values.leg1Origin.trim().length === 0) {
    errors.leg1Origin = t("validation.leg1OriginRequired");
  }
  if (values.leg1Destination.trim().length === 0) {
    errors.leg1Destination = t("validation.leg1DestinationRequired");
  }
  if (values.leg1ServiceId.trim().length === 0) {
    errors.leg1ServiceId = t("validation.leg1ServiceIdRequired");
  }
  if (values.leg1LineName.trim().length === 0) {
    errors.leg1LineName = t("validation.leg1LineNameRequired");
  }

  if (values.leg2Origin.trim().length === 0) {
    errors.leg2Origin = t("validation.leg2OriginRequired");
  } else if (
    values.leg1Destination.trim().length > 0 &&
    values.leg1Destination.trim().toLowerCase() !== values.leg2Origin.trim().toLowerCase()
  ) {
    errors.leg2Origin = t("validation.leg2OriginMismatch");
  }

  if (values.leg2Destination.trim().length === 0) {
    errors.leg2Destination = t("validation.leg2DestinationRequired");
  }
  if (values.leg2ServiceId.trim().length === 0) {
    errors.leg2ServiceId = t("validation.leg2ServiceIdRequired");
  }
  if (values.leg2LineName.trim().length === 0) {
    errors.leg2LineName = t("validation.leg2LineNameRequired");
  }

  const arrival1Ms = parseTimezoneIsoMs(values.leg1ScheduledTime);
  if (arrival1Ms === null) {
    errors.leg1ScheduledTime = t("validation.leg1TimeInvalid");
  }

  const departure2Ms = parseTimezoneIsoMs(values.leg2ScheduledTime);
  if (departure2Ms === null) {
    errors.leg2ScheduledTime = t("validation.leg2TimeInvalid");
  } else if (arrival1Ms !== null && departure2Ms <= arrival1Ms) {
    errors.leg2ScheduledTime = t("validation.leg2TimeOrder");
  }

  const delayTrimmed = values.leg1EstimatedDelayMin.trim();
  const delayNum = Number(delayTrimmed);
  if (delayTrimmed.length === 0 || !Number.isFinite(delayNum) || delayNum < 0) {
    errors.leg1EstimatedDelayMin = t("validation.delayInvalid");
  }

  const bufferTrimmed = values.userBufferMin.trim();
  const bufferNum = Number(bufferTrimmed);
  if (bufferTrimmed.length === 0 || !Number.isFinite(bufferNum) || bufferNum < 0) {
    errors.userBufferMin = t("validation.bufferInvalid");
  }

  if (
    values.platformRelation !== "same" &&
    values.platformRelation !== "different" &&
    values.platformRelation !== "unknown"
  ) {
    errors.platformRelation = t("validation.platformRelationInvalid");
  } else {
    const p1 = values.leg1Platform.trim();
    const p2 = values.leg2Platform.trim();
    if (values.platformRelation === "same") {
      if (!p1 || !p2) {
        errors.platformRelation = t("validation.platformSameRequired");
      } else if (p1.toLowerCase() !== p2.toLowerCase()) {
        errors.platformRelation = t("validation.platformSameMismatch");
      }
    } else if (values.platformRelation === "different") {
      if (!p1 || !p2) {
        errors.platformRelation = t("validation.platformDiffRequired");
      } else if (p1.toLowerCase() === p2.toLowerCase()) {
        errors.platformRelation = t("validation.platformDiffMismatch");
      }
    } else if (p1.length > 0 && p2.length > 0) {
      errors.platformRelation = t("validation.platformUnknownClear");
    }
  }

  const emailTrimmed = values.alertEmail.trim();
  if (emailTrimmed.length > 0 && !EMAIL_REGEX.test(emailTrimmed)) {
    errors.alertEmail = t("validation.emailInvalid");
  }

  return errors;
}

export interface RelativeDemoJourneySeed {
  readonly journey: JourneyInput;
  readonly now: string;
  readonly lastUpdateAt: string;
}

/**
 * Generates an interactive demo journey on the Indian winter corridor anchored
 * relative to current wall-clock time so AWS EventBridge/manual monitor sweeps
 * do not immediately archive it as expired.
 */
export function createRelativeDemoJourney(
  nowMs = Date.now()
): RelativeDemoJourneySeed {
  const baseMs = Math.floor(nowMs / 1000) * 1000;
  return {
    now: new Date(baseMs).toISOString(),
    lastUpdateAt: new Date(baseMs - 24 * MS_PER_MINUTE).toISOString(),
    journey: {
      userBufferMin: 4,
      leg1: {
        serviceId: "FM-165",
        lineName: "Kaveri Express",
        origin: "Bengaluru City",
        destination: "Mysuru Junction",
        scheduledTime: new Date(baseMs + 30 * MS_PER_MINUTE).toISOString(),
        estimatedDelayMin: 3,
        platform: "2"
      },
      leg2: {
        serviceId: "FM-268",
        lineName: "Western Ghats Express",
        origin: "Mysuru Junction",
        destination: "Mangaluru Central",
        scheduledTime: new Date(baseMs + 51 * MS_PER_MINUTE).toISOString(),
        estimatedDelayMin: 0,
        platform: "4"
      }
    }
  };
}

export function isHistoricalJourney(
  journey: JourneyInput,
  referenceMs = Date.now()
): boolean {
  const departure2Ms = parseTimezoneIsoMs(journey.leg2.scheduledTime);
  return departure2Ms !== null && departure2Ms <= referenceMs;
}

function isUnmodifiedPresetDelay(
  preset: ScenarioPreset | undefined,
  delayNum: number
): boolean {
  return preset !== undefined && preset.journey.leg1.estimatedDelayMin === delayNum;
}

function shiftIsoTimestamp(iso: string, offsetMs: number): string {
  const parsedMs = parseTimezoneIsoMs(iso);
  if (parsedMs === null) {
    return iso;
  }
  return new Date(parsedMs + offsetMs).toISOString();
}

/**
 * Shifts all timestamps in a preset by a constant offset so `scenario.now`
 * matches `nowIso`, preserving every relative gap (arrival, departure,
 * lastUpdateAt). Does not mutate the input preset.
 */
export function rebaseScenarioToNow(scenario: ScenarioPreset, nowIso: string): ScenarioPreset {
  const scenarioNowMs = parseTimezoneIsoMs(scenario.now);
  const targetNowMs = parseTimezoneIsoMs(nowIso);
  if (scenarioNowMs === null || targetNowMs === null) {
    return scenario;
  }
  const offsetMs = targetNowMs - scenarioNowMs;

  return {
    ...scenario,
    now: new Date(targetNowMs).toISOString(),
    lastUpdateAt: shiftIsoTimestamp(scenario.lastUpdateAt, offsetMs),
    journey: {
      ...scenario.journey,
      leg1: {
        ...scenario.journey.leg1,
        scheduledTime: shiftIsoTimestamp(scenario.journey.leg1.scheduledTime, offsetMs)
      },
      leg2: {
        ...scenario.journey.leg2,
        scheduledTime: shiftIsoTimestamp(scenario.journey.leg2.scheduledTime, offsetMs)
      }
    }
  };
}

export function buildCreateTripPayload(
  values: JourneyFormValues,
  scenarios: readonly ScenarioPreset[],
  nowMs = Date.now()
): CreateTripRequest {
  const delayNum = Number(values.leg1EstimatedDelayMin.trim());
  const bufferNum = Number(values.userBufferMin.trim());
  const p1 = values.leg1Platform.trim();
  const p2 = values.leg2Platform.trim();
  const emailTrimmed = values.alertEmail.trim();

  const matchedPreset = values.selectedPresetId
    ? scenarios.find((s) => s.id === values.selectedPresetId)
    : undefined;
  const rebasedPreset = matchedPreset
    ? rebaseScenarioToNow(matchedPreset, new Date(nowMs).toISOString())
    : undefined;

  const arrival1Ms = parseTimezoneIsoMs(values.leg1ScheduledTime);
  const isCurrentOrFutureJourney = arrival1Ms !== null && arrival1Ms > nowMs;
  const fallbackNowIso = isCurrentOrFutureJourney
    ? new Date(nowMs).toISOString()
    : arrival1Ms !== null
      ? new Date(arrival1Ms - 5 * MS_PER_MINUTE).toISOString()
      : "2026-12-17T06:25:00+05:30";
  const fallbackUpdateIso = isCurrentOrFutureJourney
    ? new Date(nowMs - 2 * MS_PER_MINUTE).toISOString()
    : arrival1Ms !== null
      ? new Date(arrival1Ms - 29 * MS_PER_MINUTE).toISOString()
      : "2026-12-17T06:01:00+05:30";

  const useRebasedPresetTimes =
    rebasedPreset !== undefined &&
    matchedPreset !== undefined &&
    values.leg1ScheduledTime.trim() === matchedPreset.journey.leg1.scheduledTime &&
    values.leg2ScheduledTime.trim() === matchedPreset.journey.leg2.scheduledTime;

  const journey: JourneyInput = {
    userBufferMin: bufferNum,
    leg1: {
      serviceId: values.leg1ServiceId.trim(),
      lineName: values.leg1LineName.trim(),
      origin: values.leg1Origin.trim(),
      destination: values.leg1Destination.trim(),
      scheduledTime: useRebasedPresetTimes
        ? rebasedPreset.journey.leg1.scheduledTime
        : values.leg1ScheduledTime.trim(),
      estimatedDelayMin: delayNum,
      ...(values.platformRelation !== "unknown" && p1 ? { platform: p1 } : {})
    },
    leg2: {
      serviceId: values.leg2ServiceId.trim(),
      lineName: values.leg2LineName.trim(),
      origin: values.leg2Origin.trim(),
      destination: values.leg2Destination.trim(),
      scheduledTime: useRebasedPresetTimes
        ? rebasedPreset.journey.leg2.scheduledTime
        : values.leg2ScheduledTime.trim(),
      estimatedDelayMin: 0,
      ...(values.platformRelation !== "unknown" && p2 ? { platform: p2 } : {})
    }
  };

  return {
    journey,
    ...(isUnmodifiedPresetDelay(matchedPreset, delayNum) && rebasedPreset
      ? {
          scenarioId: rebasedPreset.id,
          now: rebasedPreset.now,
          lastUpdateAt: rebasedPreset.lastUpdateAt
        }
      : rebasedPreset
        ? {
            now: rebasedPreset.now,
            lastUpdateAt: rebasedPreset.lastUpdateAt
          }
        : {
            now: fallbackNowIso,
            lastUpdateAt: fallbackUpdateIso
          }),
    ...(emailTrimmed ? { alertEmail: emailTrimmed } : {})
  };
}

export function formatIndianTime(iso: string): string {
  const ms = parseTimezoneIsoMs(iso);
  if (ms === null) {
    return iso;
  }
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date(ms));
  return `${formatted} IST`;
}

export function formatIndianDateTime(iso: string): string {
  const ms = parseTimezoneIsoMs(iso);
  if (ms === null) {
    return iso;
  }
  const datePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short"
  }).format(new Date(ms));
  const timePart = formatIndianTime(iso);
  return `${datePart}, ${timePart}`;
}

const IST_OFFSET_MS = 330 * MS_PER_MINUTE;
const DATETIME_LOCAL_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Formats a timezone-aware ISO-8601 timestamp as an Asia/Kolkata (IST)
 * `YYYY-MM-DDTHH:mm` string for `<input type="datetime-local">`.
 */
export function isoToIstDateTimeLocal(iso: string): string {
  const ms = parseTimezoneIsoMs(iso);
  if (ms === null) {
    return "";
  }
  const istDate = new Date(ms + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istDate.getUTCDate()).padStart(2, "0");
  const hour = String(istDate.getUTCHours()).padStart(2, "0");
  const minute = String(istDate.getUTCMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Converts a local IST `YYYY-MM-DDTHH:mm` control value into a valid
 * timezone-aware ISO-8601 string with explicit `+05:30` offset.
 */
export function istDateTimeLocalToIso(localValue: string): string {
  const trimmed = localValue.trim();
  if (!trimmed) {
    return "";
  }
  const match = DATETIME_LOCAL_REGEX.exec(trimmed);
  if (!match) {
    return trimmed;
  }
  const [, year, month, day, hour, minute, second] = match;
  return `${year}-${month}-${day}T${hour}:${minute}:${second ?? "00"}+05:30`;
}

/**
 * Adds `minutes` to a valid ISO-8601 timestamp and returns a `+05:30` ISO string.
 */
export function addMinutesToIsoIst(iso: string, minutes: number): string {
  const ms = parseTimezoneIsoMs(iso);
  if (ms === null) {
    return "";
  }
  const shiftedLocal = isoToIstDateTimeLocal(new Date(ms + minutes * MS_PER_MINUTE).toISOString());
  return istDateTimeLocalToIso(shiftedLocal);
}

const TIME_ONLY_REGEX = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST) for a given epoch ms.
 */
export function getIstDateKey(nowMs = Date.now()): string {
  const istDate = new Date(nowMs + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Extracts YYYY-MM-DD in IST from an ISO-8601 timestamp.
 */
export function isoToIstDateKey(iso: string): string {
  const local = isoToIstDateTimeLocal(iso);
  return local ? local.slice(0, 10) : getIstDateKey();
}

/**
 * Extracts HH:mm in IST from an ISO-8601 timestamp for `<input type="time">`.
 */
export function isoToIstTimeInput(iso: string): string {
  const local = isoToIstDateTimeLocal(iso);
  return local ? local.slice(11, 16) : "";
}

/**
 * Combines a YYYY-MM-DD date key and HH:mm time string into a valid `+05:30` ISO-8601 string.
 */
export function istDateAndTimeToIso(dateKey: string, timeStr: string): string {
  const trimmedTime = timeStr.trim();
  if (!trimmedTime) {
    return "";
  }
  const match = TIME_ONLY_REGEX.exec(trimmedTime);
  if (!match) {
    return trimmedTime;
  }
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : getIstDateKey();
  return `${safeDate}T${match[1]}:${match[2]}:${match[3] ?? "00"}+05:30`;
}

/**
 * Returns "Today", "Tomorrow", or a short IST date label for a YYYY-MM-DD key.
 */
export function getIstDateChipLabel(dateKey: string, nowMs = Date.now()): string {
  const todayKey = getIstDateKey(nowMs);
  if (dateKey === todayKey) {
    return "Today";
  }
  const tomorrowKey = getIstDateKey(nowMs + 24 * 60 * MS_PER_MINUTE);
  if (dateKey === tomorrowKey) {
    return "Tomorrow";
  }
  const ms = parseTimezoneIsoMs(`${dateKey}T00:00:00+05:30`);
  if (ms === null) {
    return dateKey;
  }
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short"
  }).format(new Date(ms));
}
