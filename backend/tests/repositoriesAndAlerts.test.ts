import { describe, expect, it } from "vitest";
import type { TripRecord } from "@fog-mode/shared";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { LocalNotificationAdapter } from "../src/providers/localNotificationAdapter.js";
import { InMemoryAlertRepository } from "../src/repositories/inMemoryAlertRepository.js";
import { InMemoryTripRepository } from "../src/repositories/inMemoryTripRepository.js";
import { AlertEngine } from "../src/services/alertEngine.js";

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
});
