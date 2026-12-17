import type {
  JourneyInput,
  NextServiceRecommendation,
  TimetableService
} from "@fog-mode/shared";
import {
  minutesBetween,
  parseTimezoneAwareTimestamp,
  resolvePlatformTransfer,
  RiskValidationError
} from "./riskEngine.js";

const MS_PER_MINUTE = 60_000;

export interface FindNextServiceInput {
  readonly journey: JourneyInput;
  readonly predictedArrival1: string;
  readonly uncertaintyMin: number;
  readonly timetable: readonly TimetableService[];
}

/**
 * Searches deterministic timetable fixtures for the earliest feasible connecting
 * service on the Leg 2 corridor. Never invents services; returns null if none match.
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

  const targetOrigin = journey.leg2.origin.trim().toLowerCase();
  const targetDestination = journey.leg2.destination.trim().toLowerCase();
  const currentServiceId = journey.leg2.serviceId.trim().toLowerCase();

  const matchingServices = timetable
    .filter((service) => {
      const sameCorridor =
        service.origin.trim().toLowerCase() === targetOrigin &&
        service.destination.trim().toLowerCase() === targetDestination;
      const isDifferentLaterService = service.serviceId.trim().toLowerCase() !== currentServiceId;
      return sameCorridor && isDifferentLaterService;
    })
    .map((service) => ({
      service,
      departureMs: parseTimezoneAwareTimestamp(
        service.scheduledDeparture,
        `timetable[${service.serviceId}].scheduledDeparture`
      )
    }))
    .filter((candidate) => candidate.departureMs > currentLeg2DepartureMs)
    .sort((a, b) => a.departureMs - b.departureMs);

  for (const candidate of matchingServices) {
    const { bufferMin } = resolvePlatformTransfer(
      journey.leg1.platform,
      candidate.service.platform
    );
    const transferNeededMin = journey.userBufferMin + bufferMin;
    const readyToBoardMs = predictedArrivalMs + transferNeededMin * MS_PER_MINUTE;
    const slackMin = minutesBetween(candidate.departureMs, readyToBoardMs);

    if (slackMin > 0) {
      const isTentativeDueToStaleData = slackMin - uncertaintyMin <= 0;
      const reason = isTentativeDueToStaleData
        ? `Earliest later service (${slackMin} min nominal slack, tentative under ±${uncertaintyMin} min data uncertainty).`
        : `Earliest later service with ${slackMin} min nominal slack (${transferNeededMin} min transfer required).`;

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
