import type {
  JourneyInput,
  NextServiceRecommendation,
  TimetableService
} from "@fog-mode/shared";
import { resolveStationCode } from "../data/stationCodes.js";
import {
  minutesBetween,
  parseTimezoneAwareTimestamp,
  resolvePlatformTransfer,
  RiskValidationError
} from "./riskEngine.js";

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

export interface FindNextServiceInput {
  readonly journey: JourneyInput;
  readonly predictedArrival1: string;
  readonly uncertaintyMin: number;
  readonly timetable: readonly TimetableService[];
}

function normalizeStationKey(value: string): string {
  return (resolveStationCode(value) ?? value).trim().toLowerCase();
}

/**
 * Searches deterministic timetable fixtures for the earliest feasible connecting
 * service on the Leg 2 corridor. Normalizes station names/codes and allows a
 * next-day fallback only when no later same-day service matches.
 */
export function findNextFeasibleService(
  input: FindNextServiceInput
): NextServiceRecommendation | null {
  const { journey, predictedArrival1, uncertaintyMin, timetable } = input;

  if (!Number.isFinite(uncertaintyMin) || uncertaintyMin < 0) {
    throw new RiskValidationError("uncertaintyMin must be a finite number >= 0.");
  }

  const predictedArrivalMs = parseTimezoneAwareTimestamp(
    predictedArrival1,
    "predictedArrival1"
  );
  const currentLeg2DepartureMs = parseTimezoneAwareTimestamp(
    journey.leg2.scheduledTime,
    "leg2.scheduledTime"
  );

  const targetOrigin = normalizeStationKey(journey.leg2.origin);
  const targetDestination = normalizeStationKey(journey.leg2.destination);
  const currentServiceId = journey.leg2.serviceId.trim().toLowerCase();

  const matchingServices = timetable
    .filter((service) => {
      const sameCorridor =
        normalizeStationKey(service.origin) === targetOrigin &&
        normalizeStationKey(service.destination) === targetDestination;
      const isDifferentService =
        service.serviceId.trim().toLowerCase() !== currentServiceId;
      return sameCorridor && isDifferentService;
    })
    .map((service) => ({
      service,
      departureMs: parseTimezoneAwareTimestamp(
        service.scheduledDeparture,
        `timetable[${service.serviceId}].scheduledDeparture`
      )
    }))
    .sort((a, b) => a.departureMs - b.departureMs);

  const sameDayLater = matchingServices.filter(
    (candidate) => candidate.departureMs > currentLeg2DepartureMs
  );
  const usingNextDayFallback = sameDayLater.length === 0;
  const candidatePool = usingNextDayFallback ? matchingServices : sameDayLater;

  for (const candidate of candidatePool) {
    const effectiveDepartureMs = usingNextDayFallback
      ? candidate.departureMs + MS_PER_DAY
      : candidate.departureMs;

    const { bufferMin } = resolvePlatformTransfer(
      journey.leg1.platform,
      candidate.service.platform
    );
    const transferNeededMin = journey.userBufferMin + bufferMin;
    const readyToBoardMs = predictedArrivalMs + transferNeededMin * MS_PER_MINUTE;
    const slackMin = minutesBetween(effectiveDepartureMs, readyToBoardMs);

    if (slackMin > 0) {
      const isTentativeDueToStaleData = slackMin - uncertaintyMin <= 0;
      const dayPrefix = usingNextDayFallback ? "Next-day demo backup: " : "";
      const reason = isTentativeDueToStaleData
        ? `${dayPrefix}Earliest later service (${slackMin} min nominal slack, tentative under ±${uncertaintyMin} min data uncertainty).`
        : `${dayPrefix}Earliest later service with ${slackMin} min nominal slack (${transferNeededMin} min transfer required).`;

      return {
        service: candidate.service,
        slackMin,
        transferNeededMin,
        isTentativeDueToStaleData,
        reason
      };
    }
  }

  return null;
}