import { randomUUID } from "node:crypto";
import type {
  CreateTripRequest,
  DataSourceMetadata,
  EvaluateJourneyResponse,
  SimulateTripRequest,
  SimulateTripResponse,
  TimetableService,
  TripRecord,
  TripResponse,
  TripsListResponse
} from "@fog-mode/shared";
import { findNextFeasibleService } from "../core/nextService.js";
import {
  evaluateConnectionRisk,
  parseTimezoneAwareTimestamp,
  resolveNowTimestamp,
  RiskValidationError
} from "../core/riskEngine.js";
import type { FeedProvider } from "../providers/feedProvider.js";
import type { SimulatedFeedProvider } from "../providers/simulatedFeed.js";
import type { AlertRepository } from "../repositories/alertRepository.js";
import type { TripRepository } from "../repositories/tripRepository.js";
import type { AlertEngine } from "./alertEngine.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MS_PER_MINUTE = 60_000;

export class TripNotFoundError extends Error {
  constructor(tripId: string) {
    super(`Trip '${tripId}' was not found.`);
    this.name = "TripNotFoundError";
  }
}

export interface TripServiceDependencies {
  readonly tripRepository: TripRepository;
  readonly alertRepository: AlertRepository;
  readonly alertEngine: AlertEngine;
  readonly feedProvider: FeedProvider;
  readonly timetable: readonly TimetableService[];
  readonly clock?: () => Date;
}

export interface TripReevaluationOutcome {
  readonly trip: TripRecord;
  readonly transitionDetected: boolean;
  readonly alertEmitted: SimulateTripResponse["alertEmitted"];
  readonly deduplicated: boolean;
  readonly dataSource: DataSourceMetadata;
}

function validateOptionalEmail(email: string | undefined): string | undefined {
  if (email === undefined) {
    return undefined;
  }
  const trimmed = email.trim();
  if (trimmed.length === 0 || !EMAIL_REGEX.test(trimmed)) {
    throw new RiskValidationError("alertEmail must be a valid email address when provided.");
  }
  return trimmed;
}

function isSimulatedFeedProvider(provider: FeedProvider): provider is SimulatedFeedProvider {
  return typeof (provider as SimulatedFeedProvider).setTripSimulation === "function";
}

export class TripService {
  private readonly clock: () => Date;

  constructor(private readonly deps: TripServiceDependencies) {
    this.clock = deps.clock ?? (() => new Date());
  }

  private evaluateWithFeed(params: {
    readonly tripId: string;
    readonly journey: CreateTripRequest["journey"];
    readonly scenarioId?: string;
    readonly fallbackDelayMin: number;
    readonly now: string | Date;
    readonly lastUpdateAtOverride?: string;
    readonly persistedLastUpdateAt?: string;
    readonly preferPersistedState?: boolean;
  }): Promise<{
    readonly delayMin: number;
    readonly assessment: EvaluateJourneyResponse;
  }> {
    return Promise.resolve(
      this.deps.feedProvider.getFeedReading({
        tripId: params.tripId,
        leg1ServiceId: params.journey.leg1.serviceId,
        leg2ServiceId: params.journey.leg2.serviceId,
        ...(params.scenarioId !== undefined ? { scenarioId: params.scenarioId } : {}),
        fallbackDelayMin: params.fallbackDelayMin,
        now: params.now,
        ...(params.lastUpdateAtOverride !== undefined
          ? { lastUpdateAtOverride: params.lastUpdateAtOverride }
          : {}),
        ...(params.persistedLastUpdateAt !== undefined
          ? { persistedLastUpdateAt: params.persistedLastUpdateAt }
          : {}),
        ...(params.preferPersistedState !== undefined
          ? { preferPersistedState: params.preferPersistedState }
          : {})
      })
    ).then(async (feedReading) => {
      const evaluation = evaluateConnectionRisk({
        journey: params.journey,
        currentDelayMin: feedReading.leg1DelayMin,
        lastUpdateAt: feedReading.lastUpdateAt,
        now: params.now
      });

      let nextFeasibleService = null;
      if (
        feedReading.dataSource.mode === "LIVE_RAILKIT" &&
        typeof this.deps.feedProvider.getBackupServices === "function"
      ) {
        const liveBackups = await this.deps.feedProvider.getBackupServices({
          origin: params.journey.leg2.origin,
          destination: params.journey.leg2.destination,
          leg2ScheduledTime: params.journey.leg2.scheduledTime
        });
        if (liveBackups.services.length > 0) {
          nextFeasibleService = findNextFeasibleService({
            journey: params.journey,
            predictedArrival1: evaluation.margins.predictedArrival1,
            uncertaintyMin: evaluation.margins.uncertaintyMin,
            timetable: liveBackups.services
          });
        }
      }

      if (nextFeasibleService === null) {
        nextFeasibleService = findNextFeasibleService({
          journey: params.journey,
          predictedArrival1: evaluation.margins.predictedArrival1,
          uncertaintyMin: evaluation.margins.uncertaintyMin,
          timetable: this.deps.timetable
        });
      }

      const assessment: EvaluateJourneyResponse = {
        state: evaluation.state,
        summary: evaluation.summary,
        margins: evaluation.margins,
        reasons: evaluation.reasons,
        nextFeasibleService,
        dataSource: feedReading.dataSource
      };

      return {
        delayMin: feedReading.leg1DelayMin,
        assessment
      };
    });
  }

  async createTrip(request: CreateTripRequest): Promise<TripResponse> {
    if (!request || typeof request !== "object" || !request.journey) {
      throw new RiskValidationError("Request body must include a valid journey.");
    }

    const alertEmail = validateOptionalEmail(request.alertEmail);
    const nowInput = request.now ?? this.clock();
    const nowIso = new Date(resolveNowTimestamp(nowInput)).toISOString();

    if (request.lastUpdateAt !== undefined) {
      parseTimezoneAwareTimestamp(request.lastUpdateAt, "lastUpdateAt");
    }

    const tripId = `trp_${randomUUID().slice(0, 8)}`;

    const { delayMin, assessment } = await this.evaluateWithFeed({
      tripId,
      journey: request.journey,
      ...(request.scenarioId !== undefined ? { scenarioId: request.scenarioId } : {}),
      fallbackDelayMin: request.journey.leg1.estimatedDelayMin,
      now: nowIso,
      ...(request.lastUpdateAt !== undefined ? { lastUpdateAtOverride: request.lastUpdateAt } : {})
    });

    if (
      assessment.dataSource.mode === "DEMO_SIMULATED" &&
      isSimulatedFeedProvider(this.deps.feedProvider)
    ) {
      this.deps.feedProvider.setTripSimulation(tripId, {
        delayMin,
        lastUpdateAt: assessment.dataSource.lastUpdateAt,
        leg2DelayMin: request.journey.leg2.estimatedDelayMin
      });
    }

    const trip: TripRecord = {
      tripId,
      journey: {
        ...request.journey,
        leg1: {
          ...request.journey.leg1,
          estimatedDelayMin: delayMin
        }
      },
      ...(request.scenarioId !== undefined ? { scenarioId: request.scenarioId } : {}),
      ...(alertEmail !== undefined ? { alertEmail } : {}),
      currentDelayMin: delayMin,
      active: true,
      stateEpoch: 0,
      assessment,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    await this.deps.tripRepository.create(trip);

    return {
      trip,
      alerts: [],
      dataSource: assessment.dataSource
    };
  }

  async getTrip(tripId: string): Promise<TripResponse> {
    if (!tripId || tripId.trim().length === 0) {
      throw new RiskValidationError("tripId is required.");
    }

    const trip = await this.deps.tripRepository.getById(tripId.trim());
    if (!trip) {
      throw new TripNotFoundError(tripId);
    }

    const alerts = await this.deps.alertRepository.listByTripId(trip.tripId);

    return {
      trip,
      alerts,
      dataSource: trip.assessment.dataSource
    };
  }

  async listActiveTrips(): Promise<TripsListResponse> {
    const trips = await this.deps.tripRepository.listActive();
    const nowIso = this.clock().toISOString();
    const latestSource = trips[0]?.assessment.dataSource ?? {
      mode: "DEMO_SIMULATED",
      label: "Simulated Rail Telemetry (Demo Fixture)",
      lastUpdateAt: nowIso,
      fetchedAt: nowIso,
      dataAgeMin: 0,
      isStale: false
    };

    return {
      trips,
      dataSource: latestSource
    };
  }

  async simulateTrip(tripId: string, request: SimulateTripRequest): Promise<SimulateTripResponse> {
    if (!tripId || tripId.trim().length === 0) {
      throw new RiskValidationError("tripId is required.");
    }
    if (!request || typeof request !== "object") {
      throw new RiskValidationError("Simulation payload is required.");
    }
    if (
      typeof request.delayMin !== "number" ||
      !Number.isFinite(request.delayMin) ||
      request.delayMin < 0
    ) {
      throw new RiskValidationError("delayMin must be a finite number >= 0.");
    }
    if (
      request.feedAgeMin !== undefined &&
      (typeof request.feedAgeMin !== "number" ||
        !Number.isFinite(request.feedAgeMin) ||
        request.feedAgeMin < 0)
    ) {
      throw new RiskValidationError("feedAgeMin must be a finite number >= 0 when provided.");
    }

    const existing = await this.deps.tripRepository.getById(tripId.trim());
    if (!existing) {
      throw new TripNotFoundError(tripId);
    }

    const nowInput = request.now ?? this.clock();
    const nowMs = resolveNowTimestamp(nowInput);
    const nowIso = new Date(nowMs).toISOString();

    const lastUpdateAt =
      request.lastUpdateAt !== undefined
        ? new Date(parseTimezoneAwareTimestamp(request.lastUpdateAt, "lastUpdateAt")).toISOString()
        : request.feedAgeMin !== undefined
          ? new Date(nowMs - request.feedAgeMin * MS_PER_MINUTE).toISOString()
          : nowIso;

    if (isSimulatedFeedProvider(this.deps.feedProvider)) {
      this.deps.feedProvider.setTripSimulation(existing.tripId, {
        delayMin: request.delayMin,
        lastUpdateAt,
        leg2DelayMin: existing.journey.leg2.estimatedDelayMin
      });
    }

    const outcome = await this.evaluateExistingTrip(existing, nowIso, lastUpdateAt);

    return {
      trip: outcome.trip,
      alertEmitted: outcome.alertEmitted,
      deduplicated: outcome.deduplicated,
      dataSource: outcome.dataSource
    };
  }

  async evaluateExistingTrip(
    existing: TripRecord,
    now: string | Date,
    lastUpdateAtOverride?: string
  ): Promise<TripReevaluationOutcome> {
    const nowIso = new Date(resolveNowTimestamp(now)).toISOString();

    const isSimulatedTrip = existing.assessment.dataSource.mode === "DEMO_SIMULATED";
    const { delayMin, assessment } = await this.evaluateWithFeed({
      tripId: existing.tripId,
      journey: existing.journey,
      ...(existing.scenarioId !== undefined ? { scenarioId: existing.scenarioId } : {}),
      fallbackDelayMin: existing.currentDelayMin,
      now: nowIso,
      persistedLastUpdateAt: existing.assessment.dataSource.lastUpdateAt,
      ...(isSimulatedTrip ? { preferPersistedState: true } : {}),
      ...(lastUpdateAtOverride !== undefined ? { lastUpdateAtOverride } : {})
    });

    const previousState = existing.assessment.state;
    const nextState = assessment.state;

    const transitionResult = await this.deps.alertEngine.evaluateTransition({
      tripId: existing.tripId,
      stateEpoch: existing.stateEpoch,
      previousState,
      currentState: nextState,
      summary: assessment.summary,
      ...(existing.alertEmail !== undefined ? { recipientEmail: existing.alertEmail } : {}),
      timestamp: nowIso
    });

    const nextEpoch = transitionResult.transitionDetected
      ? existing.stateEpoch + 1
      : existing.stateEpoch;

    const updatedTrip: TripRecord = {
      ...existing,
      journey: {
        ...existing.journey,
        leg1: {
          ...existing.journey.leg1,
          estimatedDelayMin: delayMin
        }
      },
      currentDelayMin: delayMin,
      stateEpoch: nextEpoch,
      assessment,
      updatedAt: nowIso
    };

    await this.deps.tripRepository.save(updatedTrip, {
      expectedStateEpoch: existing.stateEpoch,
      expectedUpdatedAt: existing.updatedAt
    });

    return {
      trip: updatedTrip,
      transitionDetected: transitionResult.transitionDetected,
      alertEmitted: transitionResult.alertEmitted,
      deduplicated: transitionResult.deduplicated,
      dataSource: assessment.dataSource
    };
  }
}
