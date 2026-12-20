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
  TripSimulationState,
  TripsListResponse
} from "@fog-mode/shared";
import { findNextFeasibleService } from "../core/nextService.js";
import {
  evaluateConnectionRisk,
  parseTimezoneAwareTimestamp,
  resolveNowTimestamp,
  RiskValidationError
} from "../core/riskEngine.js";
import { SCENARIO_PRESETS } from "../data/scenarios.js";
import { DEMO_LEG2_TIMETABLE_ANCHORS, shiftTimetableByOffset } from "../data/timetable.js";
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

function resolveTimetableForJourney(
  timetable: readonly TimetableService[],
  journey: CreateTripRequest["journey"],
  scenarioId: string | undefined
): readonly TimetableService[] {
  const targetLeg2Ms = parseTimezoneAwareTimestamp(
    journey.leg2.scheduledTime,
    "leg2.scheduledTime"
  );

  let referenceIso: string | undefined;
  if (scenarioId !== undefined) {
    const preset = SCENARIO_PRESETS.find((item) => item.id === scenarioId);
    if (preset) {
      referenceIso = preset.journey.leg2.scheduledTime;
    }
  }
  if (referenceIso === undefined) {
    referenceIso = DEMO_LEG2_TIMETABLE_ANCHORS[journey.leg2.serviceId];
  }
  if (referenceIso === undefined) {
    const matchingService = timetable.find(
      (service) => service.serviceId === journey.leg2.serviceId
    );
    if (matchingService) {
      referenceIso = matchingService.scheduledDeparture;
    }
  }

  if (referenceIso === undefined) {
    return timetable;
  }

  const referenceMs = Date.parse(referenceIso);
  if (!Number.isFinite(referenceMs)) {
    return timetable;
  }

  return shiftTimetableByOffset(timetable, targetLeg2Ms - referenceMs);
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
        leg1Origin: params.journey.leg1.origin,
        leg1Destination: params.journey.leg1.destination,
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

      const effectiveTimetable = resolveTimetableForJourney(
        this.deps.timetable,
        params.journey,
        params.scenarioId
      );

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
          timetable: effectiveTimetable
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

    const simulation: TripSimulationState = {
      delayMin,
      lastUpdateAt: assessment.dataSource.lastUpdateAt,
      leg2DelayMin: request.journey.leg2.estimatedDelayMin,
      recordedAt: nowIso
    };

    if (
      assessment.dataSource.mode === "DEMO_SIMULATED" &&
      isSimulatedFeedProvider(this.deps.feedProvider)
    ) {
      this.deps.feedProvider.setTripSimulation(tripId, simulation);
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
      simulation,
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

    const simulation: TripSimulationState = {
      delayMin: request.delayMin,
      lastUpdateAt,
      leg2DelayMin: existing.journey.leg2.estimatedDelayMin,
      recordedAt: nowIso
    };

    if (isSimulatedFeedProvider(this.deps.feedProvider)) {
      this.deps.feedProvider.setTripSimulation(existing.tripId, simulation);
    }

    const existingWithSimulation: TripRecord = {
      ...existing,
      simulation
    };

    const outcome = await this.evaluateExistingTrip(existingWithSimulation, nowIso, lastUpdateAt);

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
    if (
      isSimulatedTrip &&
      isSimulatedFeedProvider(this.deps.feedProvider) &&
      existing.simulation !== undefined
    ) {
      const inMemory = this.deps.feedProvider.getTripSimulation(existing.tripId);
      const shouldRehydrate =
        inMemory === undefined ||
        (existing.simulation.recordedAt !== undefined &&
          inMemory.recordedAt !== undefined &&
          Date.parse(existing.simulation.recordedAt) > Date.parse(inMemory.recordedAt));
      if (shouldRehydrate) {
        this.deps.feedProvider.setTripSimulation(existing.tripId, existing.simulation);
      }
    }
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

    // 1. Record alert transition idempotently first (safe to retry, no external notification yet).
    const recordedTransition = await this.deps.alertEngine.recordTransition({
      tripId: existing.tripId,
      stateEpoch: existing.stateEpoch,
      previousState,
      currentState: nextState,
      summary: assessment.summary,
      dataSourceMode: assessment.dataSource.mode,
      ...(existing.alertEmail !== undefined ? { recipientEmail: existing.alertEmail } : {}),
      timestamp: nowIso
    });

    const nextEpoch = recordedTransition.transitionDetected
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

    // 2. Persist updated trip with optimistic concurrency before dispatching notifications.
    await this.deps.tripRepository.save(updatedTrip, {
      expectedStateEpoch: existing.stateEpoch,
      expectedUpdatedAt: existing.updatedAt
    });

    // 3. Dispatch notification only after save succeeds (winning the stateEpoch CAS);
    //    this also safely dispatches any orphaned undispatched alert record once.
    //    Never turn a saved trip update into a 500 if notification dispatch fails.
    let alertEmitted: SimulateTripResponse["alertEmitted"] = null;
    const isRecoveredOrphan =
      recordedTransition.deduplicated &&
      recordedTransition.record !== null &&
      recordedTransition.record.dispatched === false;
    if (
      recordedTransition.transitionDetected &&
      recordedTransition.record !== null &&
      (!recordedTransition.deduplicated || isRecoveredOrphan)
    ) {
      try {
        alertEmitted = await this.deps.alertEngine.dispatchRecordedTransition(
          recordedTransition.record,
          existing.alertEmail
        );
      } catch (dispatchError) {
        const detail =
          dispatchError instanceof Error ? dispatchError.message : "Notification dispatch failed.";
        console.error(
          JSON.stringify({
            event: "fog_mode_alert_dispatch_failed",
            tripId: existing.tripId,
            idempotencyKey: recordedTransition.record.idempotencyKey,
            error: detail
          })
        );
        alertEmitted = {
          ...recordedTransition.record,
          notificationStatus: "FAILED_SNS",
          notificationDetail: detail
        };
      }
    }

    return {
      trip: updatedTrip,
      transitionDetected: recordedTransition.transitionDetected,
      alertEmitted,
      deduplicated: isRecoveredOrphan ? false : recordedTransition.deduplicated,
      dataSource: assessment.dataSource
    };
  }
}
