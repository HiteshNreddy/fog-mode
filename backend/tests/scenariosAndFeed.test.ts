import { describe, expect, it } from "vitest";
import { findNextFeasibleService } from "../src/core/nextService.js";
import { evaluateConnectionRisk } from "../src/core/riskEngine.js";
import { rebaseScenarioToNow, SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { DEMO_TIMETABLE, rebaseTimetableToNow } from "../src/data/timetable.js";
import { createBackendContainer } from "../src/handlers/httpRouter.js";
import { SimulatedFeedProvider } from "../src/providers/simulatedFeed.js";

describe("scenarios and simulatedFeed", () => {
  it("evaluates all five required scenarios to their expected states", () => {
    const provider = new SimulatedFeedProvider();
    const expectedIds = [
      "clear-morning",
      "tight-connection",
      "heavy-delay",
      "old-observation",
      "no-backup-service"
    ];

    expect(SCENARIO_PRESETS.map((s) => s.id)).toEqual(expectedIds);

    for (const scenario of SCENARIO_PRESETS) {
      const feed = provider.getFeedReading({
        leg1ServiceId: scenario.journey.leg1.serviceId,
        leg2ServiceId: scenario.journey.leg2.serviceId,
        scenarioId: scenario.id,
        now: scenario.now
      });

      expect(feed.dataSource.mode).toBe("DEMO_SIMULATED");

      const evaluation = evaluateConnectionRisk({
        journey: scenario.journey,
        currentDelayMin: feed.leg1DelayMin,
        lastUpdateAt: feed.lastUpdateAt,
        now: scenario.now
      });

      expect(evaluation.state).toBe(scenario.expectedState);

      const next = findNextFeasibleService({
        journey: scenario.journey,
        predictedArrival1: evaluation.margins.predictedArrival1,
        uncertaintyMin: evaluation.margins.uncertaintyMin,
        timetable: DEMO_TIMETABLE
      });

      if (scenario.id === "no-backup-service") {
        expect(next).toBeNull();
      } else {
        expect(next).not.toBeNull();
      }
    }
  });

  it("tags all simulated feed readings and timetable fixtures as DEMO_SIMULATED", () => {
    const provider = new SimulatedFeedProvider();
    const reading1 = provider.getFeedReading({
      leg1ServiceId: "CUSTOM-901",
      leg2ServiceId: "CUSTOM-902",
      now: "2026-12-17T12:00:00Z"
    });
    const reading2 = provider.getFeedReading({
      leg1ServiceId: "CUSTOM-901",
      leg2ServiceId: "CUSTOM-902",
      now: "2026-12-17T12:00:00Z"
    });

    expect(reading1).toEqual(reading2);
    expect(reading1.dataSource.mode).toBe("DEMO_SIMULATED");
    expect(DEMO_TIMETABLE.every((s) => s.dataMode === "DEMO_SIMULATED")).toBe(true);
  });

  it("rebases every scenario preset and timetable without mutating fixtures while preserving expectedState", () => {
    const targetNowIso = "2027-01-15T12:00:00.000Z";
    const snapshotBefore = JSON.stringify(SCENARIO_PRESETS);

    for (const scenario of SCENARIO_PRESETS) {
      const rebased = rebaseScenarioToNow(scenario, targetNowIso);
      expect(rebased.now).toBe(targetNowIso);

      const evaluation = evaluateConnectionRisk({
        journey: rebased.journey,
        currentDelayMin: rebased.journey.leg1.estimatedDelayMin,
        lastUpdateAt: rebased.lastUpdateAt,
        now: rebased.now
      });
      expect(evaluation.state).toBe(scenario.expectedState);

      const rebasedTimetable = rebaseTimetableToNow(DEMO_TIMETABLE, scenario.now, targetNowIso);
      const next = findNextFeasibleService({
        journey: rebased.journey,
        predictedArrival1: evaluation.margins.predictedArrival1,
        uncertaintyMin: evaluation.margins.uncertaintyMin,
        timetable: rebasedTimetable
      });
      if (scenario.id === "no-backup-service") {
        expect(next).toBeNull();
      } else {
        expect(next).not.toBeNull();
      }
    }

    expect(JSON.stringify(SCENARIO_PRESETS)).toBe(snapshotBefore);
  });

  it("finds fallback services FM-214 for rebased Heavy Delay and FM-272 for relative Indian corridor trips via TripService", async () => {
    const targetNowIso = "2027-01-15T12:00:00.000Z";
    const container = createBackendContainer(() => new Date(targetNowIso));

    const heavyPreset = SCENARIO_PRESETS.find((s) => s.id === "heavy-delay")!;
    const rebasedHeavy = rebaseScenarioToNow(heavyPreset, targetNowIso);
    const heavyTrip = await container.tripService.createTrip({
      journey: rebasedHeavy.journey,
      scenarioId: rebasedHeavy.id,
      now: rebasedHeavy.now,
      lastUpdateAt: rebasedHeavy.lastUpdateAt
    });
    expect(heavyTrip.trip.assessment.state).toBe("MISSED");
    expect(heavyTrip.trip.assessment.nextFeasibleService?.service.serviceId).toBe("FM-214");

    const noBackupPreset = SCENARIO_PRESETS.find((s) => s.id === "no-backup-service")!;
    const rebasedNoBackup = rebaseScenarioToNow(noBackupPreset, targetNowIso);
    const noBackupTrip = await container.tripService.createTrip({
      journey: rebasedNoBackup.journey,
      scenarioId: rebasedNoBackup.id,
      now: rebasedNoBackup.now,
      lastUpdateAt: rebasedNoBackup.lastUpdateAt
    });
    expect(noBackupTrip.trip.assessment.state).toBe("MISSED");
    expect(noBackupTrip.trip.assessment.nextFeasibleService).toBeNull();

    // Relative Indian corridor demo (FM-165 -> FM-268) shifted to targetNowIso
    const baseMs = Date.parse(targetNowIso);
    const indianTrip = await container.tripService.createTrip({
      journey: {
        userBufferMin: 4,
        leg1: {
          serviceId: "FM-165",
          lineName: "Kaveri Express",
          origin: "Bengaluru City",
          destination: "Mysuru Junction",
          scheduledTime: new Date(baseMs + 30 * 60_000).toISOString(),
          estimatedDelayMin: 3,
          platform: "2"
        },
        leg2: {
          serviceId: "FM-268",
          lineName: "Western Ghats Express",
          origin: "Mysuru Junction",
          destination: "Mangaluru Central",
          scheduledTime: new Date(baseMs + 51 * 60_000).toISOString(),
          estimatedDelayMin: 0,
          platform: "4"
        }
      },
      now: targetNowIso,
      lastUpdateAt: new Date(baseMs - 24 * 60_000).toISOString()
    });
    expect(indianTrip.trip.assessment.nextFeasibleService?.service.serviceId).toBe("FM-272");

    // Verify fallback services remain preserved across simulateTrip AND MonitorHandler sweeps.
    const simulatedHeavy = await container.tripService.simulateTrip(heavyTrip.trip.tripId, {
      delayMin: 26,
      feedAgeMin: 1,
      now: "2027-01-15T12:01:00.000Z"
    });
    expect(simulatedHeavy.trip.assessment.nextFeasibleService?.service.serviceId).toBe("FM-214");

    await container.monitorHandler.run("2027-01-15T12:02:00.000Z");
    const monitoredHeavy = await container.tripService.getTrip(heavyTrip.trip.tripId);
    const monitoredIndian = await container.tripService.getTrip(indianTrip.trip.tripId);
    expect(monitoredHeavy.trip.assessment.nextFeasibleService?.service.serviceId).toBe("FM-214");
    expect(monitoredIndian.trip.assessment.nextFeasibleService?.service.serviceId).toBe("FM-272");
  });
});
