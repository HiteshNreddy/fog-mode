import { describe, expect, it } from "vitest";
import { findNextFeasibleService } from "../src/core/nextService.js";
import { evaluateConnectionRisk } from "../src/core/riskEngine.js";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { DEMO_TIMETABLE } from "../src/data/timetable.js";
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
});
