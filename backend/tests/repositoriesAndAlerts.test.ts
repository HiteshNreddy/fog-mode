import { describe, expect, it } from "vitest";
import type { TripRecord } from "@fog-mode/shared";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { DEMO_TIMETABLE } from "../src/data/timetable.js";
import { LocalNotificationAdapter } from "../src/providers/localNotificationAdapter.js";
import { SimulatedFeedProvider } from "../src/providers/simulatedFeed.js";
import { InMemoryAlertRepository } from "../src/repositories/inMemoryAlertRepository.js";
import { InMemoryTripRepository } from "../src/repositories/inMemoryTripRepository.js";
import { TripConcurrencyError } from "../src/repositories/tripRepository.js";
import { AlertEngine } from "../src/services/alertEngine.js";
import { TripService } from "../src/services/tripService.js";

function makeSampleTrip(tripId: string): TripRecord {
  const preset = SCENARIO_PRESETS[0]!;
  return {
    tripId,
    journey: preset.journey,
    scenarioId: preset.id,
    alertEmail: "traveller@example.com",
    currentDelayMin: 2,
    active: true,
    stateEpoch: 0,
    createdAt: preset.now,
    updatedAt: preset.now,
    assessment: {
      state: "SAFE",
      summary: "Connection safe",
      margins: {
        platformRelation: "same",
        platformBufferMin: 3,
        userBufferMin: 4,
        transferNeededMin: 7,
        predictedArrival1: "2026-12-17T08:32:00.000Z",
        dataAgeMin: 1,
        uncertaintyMin: 2,
        slackMin: 11,
        bestCaseSlackMin: 13,
        worstCaseSlackMin: 9
      },
      reasons: [],
      nextFeasibleService: null,
      dataSource: {
        mode: "DEMO_SIMULATED",
        label: "Simulated Rail Telemetry (Demo Fixture)",
        lastUpdateAt: preset.lastUpdateAt,
        fetchedAt: preset.now,
        dataAgeMin: 1,
        isStale: false
      }
    }
  };
}

describe("repositories and alertEngine", () => {
  it("persists, retrieves, lists active, and updates trips in InMemoryTripRepository", async () => {
    const repo = new InMemoryTripRepository();
    const trip1 = makeSampleTrip("trp_1");
    const trip2: TripRecord = { ...makeSampleTrip("trp_2"), active: false };

    await repo.create(trip1);
    await repo.create(trip2);

    await expect(repo.create(trip1)).rejects.toThrow(/already exists/);
    expect(await repo.getById("trp_1")).toEqual(trip1);
    expect(await repo.getById("missing")).toBeNull();
    expect(await repo.listActive()).toEqual([trip1]);

    const updated = { ...trip1, currentDelayMin: 12 };
    await repo.save(updated);
    expect((await repo.getById("trp_1"))?.currentDelayMin).toBe(12);
  });

  it("emits state-transition alerts once and suppresses unchanged states", async () => {
    const alertRepo = new InMemoryAlertRepository();
    const notifier = new LocalNotificationAdapter();
    const engine = new AlertEngine(alertRepo, notifier);

    // SAFE -> SAFE: no transition
    const unchanged = await engine.evaluateTransition({
      tripId: "trp_1",
      stateEpoch: 0,
      previousState: "SAFE",
      currentState: "SAFE",
      summary: "Still safe",
      timestamp: "2026-12-17T08:16:00Z"
    });
    expect(unchanged.transitionDetected).toBe(false);
    expect(unchanged.alertEmitted).toBeNull();

    // SAFE -> AT_RISK: notify once
    const toRisk = await engine.evaluateTransition({
      tripId: "trp_1",
      stateEpoch: 0,
      previousState: "SAFE",
      currentState: "AT_RISK",
      summary: "Tight margin",
      recipientEmail: "traveller@example.com",
      timestamp: "2026-12-17T08:17:00Z"
    });
    expect(toRisk.alertEmitted?.transitionType).toBe("ESCALATION_TO_AT_RISK");
    expect(toRisk.alertEmitted?.notificationStatus).toBe("RECORDED_LOCAL");
    expect(toRisk.alertEmitted?.notificationDetail).toMatch(/not enabled in local mode/i);
    expect(toRisk.alertEmitted?.dataSourceMode).toBe("DEMO_SIMULATED");

    // AT_RISK -> MISSED: notify once
    const toMissed = await engine.evaluateTransition({
      tripId: "trp_1",
      stateEpoch: 1,
      previousState: "AT_RISK",
      currentState: "MISSED",
      summary: "Delayed past departure",
      timestamp: "2026-12-17T08:18:00Z"
    });
    expect(toMissed.alertEmitted?.transitionType).toBe("ESCALATION_TO_MISSED");

    // MISSED -> SAFE: recovery notify once
    const toSafe = await engine.evaluateTransition({
      tripId: "trp_1",
      stateEpoch: 2,
      previousState: "MISSED",
      currentState: "SAFE",
      summary: "Delay cleared",
      timestamp: "2026-12-17T08:19:00Z"
    });
    expect(toSafe.alertEmitted?.transitionType).toBe("RECOVERY_TO_SAFE");

    // AT_RISK -> SAFE recovery also produces RECOVERY_TO_SAFE
    const atRiskToSafe = await engine.evaluateTransition({
      tripId: "trp_2",
      stateEpoch: 1,
      previousState: "AT_RISK",
      currentState: "SAFE",
      summary: "Margin restored",
      timestamp: "2026-12-17T08:20:00Z"
    });
    expect(atRiskToSafe.alertEmitted?.transitionType).toBe("RECOVERY_TO_SAFE");
    expect(notifier.getDispatchedEvents()).toHaveLength(4);
  });

  it("deduplicates concurrent transition evaluations atomically via idempotencyKey", async () => {
    const alertRepo = new InMemoryAlertRepository();
    const notifier = new LocalNotificationAdapter();
    const engine = new AlertEngine(alertRepo, notifier);

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        engine.evaluateTransition({
          tripId: "trp_concurrent",
          stateEpoch: 0,
          previousState: "SAFE",
          currentState: "AT_RISK",
          summary: "Concurrent check",
          recipientEmail: "traveller@example.com",
          timestamp: "2026-12-17T08:17:00Z"
        })
      )
    );

    const emitted = results.filter((r) => r.alertEmitted !== null);
    const deduplicated = results.filter((r) => r.deduplicated);

    expect(emitted).toHaveLength(1);
    expect(deduplicated).toHaveLength(4);
    expect(await alertRepo.listByTripId("trp_concurrent")).toHaveLength(1);
    expect(notifier.getDispatchedEvents()).toHaveLength(1);
  });

  it("records alert idempotently without dispatching notifications when save throws TripConcurrencyError", async () => {
    const tripRepo = new InMemoryTripRepository();
    const alertRepo = new InMemoryAlertRepository();
    const notifier = new LocalNotificationAdapter();
    const engine = new AlertEngine(alertRepo, notifier);
    const feedProvider = new SimulatedFeedProvider();
    const trip = makeSampleTrip("trp_race");
    await tripRepo.create(trip);

    // Override save to simulate a concurrent modification conflict.
    const originalSave = tripRepo.save.bind(tripRepo);
    tripRepo.save = async () => {
      throw new TripConcurrencyError(trip.tripId);
    };

    const tripService = new TripService({
      tripRepository: tripRepo,
      alertRepository: alertRepo,
      alertEngine: engine,
      feedProvider,
      timetable: DEMO_TIMETABLE
    });

    feedProvider.setTripSimulation(trip.tripId, {
      delayMin: 30,
      lastUpdateAt: "2026-12-17T08:16:00.000Z"
    });

    await expect(
      tripService.evaluateExistingTrip(trip, "2026-12-17T08:16:00.000Z")
    ).rejects.toBeInstanceOf(TripConcurrencyError);

    expect(await alertRepo.listByTripId(trip.tripId)).toHaveLength(1);
    expect(notifier.getDispatchedEvents()).toHaveLength(0);

    // Restore original save and retry: the orphaned alert (dispatched: false) MUST now dispatch once.
    tripRepo.save = originalSave;
    const retried = await tripService.evaluateExistingTrip(trip, "2026-12-17T08:16:30.000Z");
    expect(retried.trip.stateEpoch).toBe(1);
    expect(retried.deduplicated).toBe(false);
    expect(retried.alertEmitted).not.toBeNull();
    expect(retried.alertEmitted?.dispatched).toBe(true);
    expect(notifier.getDispatchedEvents()).toHaveLength(1);

    // Once dispatched, a duplicate recordTransition for the same epoch/transition deduplicates cleanly.
    const dupCheck = await engine.recordTransition({
      tripId: trip.tripId,
      stateEpoch: 0,
      previousState: "SAFE",
      currentState: "MISSED",
      summary: "Duplicate check",
      timestamp: "2026-12-17T08:17:00.000Z"
    });
    expect(dupCheck.deduplicated).toBe(true);
    expect(dupCheck.record).toBeNull();
  });

  it("does not throw after saving the trip if notification dispatch fails", async () => {
    const tripRepo = new InMemoryTripRepository();
    const alertRepo = new InMemoryAlertRepository();
    const failingNotifier = {
      dispatch: async () => {
        throw new Error("SNS publish timeout");
      }
    };
    const engine = new AlertEngine(alertRepo, failingNotifier);
    const feedProvider = new SimulatedFeedProvider();
    const trip = makeSampleTrip("trp_dispatch_fail");
    await tripRepo.create(trip);

    const tripService = new TripService({
      tripRepository: tripRepo,
      alertRepository: alertRepo,
      alertEngine: engine,
      feedProvider,
      timetable: DEMO_TIMETABLE
    });

    feedProvider.setTripSimulation(trip.tripId, {
      delayMin: 30,
      lastUpdateAt: "2026-12-17T08:16:00.000Z"
    });

    const outcome = await tripService.evaluateExistingTrip(trip, "2026-12-17T08:16:00.000Z");
    expect(outcome.trip.assessment.state).toBe("MISSED");
    expect(outcome.trip.stateEpoch).toBe(1);
    expect(outcome.alertEmitted?.notificationStatus).toBe("FAILED_SNS");
    expect(outcome.alertEmitted?.notificationDetail).toContain("SNS publish timeout");
    expect((await tripRepo.getById(trip.tripId))?.stateEpoch).toBe(1);
  });
});
