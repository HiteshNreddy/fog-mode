import { describe, expect, it } from "vitest";
import { findNextFeasibleService } from "../src/core/nextService.js";
import { evaluateConnectionRisk } from "../src/core/riskEngine.js";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { DEMO_TIMETABLE } from "../src/data/timetable.js";

describe("nextService", () => {
  it("finds the earliest feasible connecting service from fixtures for Heavy Delay", () => {
    const heavyDelay = SCENARIO_PRESETS.find((s) => s.id === "heavy-delay")!;
    const evalResult = evaluateConnectionRisk({
      journey: heavyDelay.journey,
      lastUpdateAt: heavyDelay.lastUpdateAt,
      now: heavyDelay.now
    });

    const next = findNextFeasibleService({
      journey: heavyDelay.journey,
      predictedArrival1: evalResult.margins.predictedArrival1,
      uncertaintyMin: evalResult.margins.uncertaintyMin,
      timetable: DEMO_TIMETABLE
    });

    expect(next).not.toBeNull();
    // Leg 1 arrives 10:35Z (platform 3). FM-214 departs 10:55Z (platform 3 -> same=3 + user=4 -> 7 min -> ready 10:42Z -> +13 min slack)
    expect(next?.service.serviceId).toBe("FM-214");
    expect(next?.service.dataMode).toBe("DEMO_SIMULATED");
    expect(next?.slackMin).toBe(13);
    expect(next?.isTentativeDueToStaleData).toBe(false);
  });

  it("returns null when no later service exists in the timetable fixture", () => {
    const noBackup = SCENARIO_PRESETS.find((s) => s.id === "no-backup-service")!;
    const evalResult = evaluateConnectionRisk({
      journey: noBackup.journey,
      lastUpdateAt: noBackup.lastUpdateAt,
      now: noBackup.now
    });

    const next = findNextFeasibleService({
      journey: noBackup.journey,
      predictedArrival1: evalResult.margins.predictedArrival1,
      uncertaintyMin: evalResult.margins.uncertaintyMin,
      timetable: DEMO_TIMETABLE
    });

    expect(evalResult.state).toBe("MISSED");
    expect(next).toBeNull();
  });

  it("flags tentative recommendations when stale-data uncertainty exceeds candidate slack", () => {
    const tight = SCENARIO_PRESETS.find((s) => s.id === "tight-connection")!;
    // Arrival 09:16Z on platform 1 -> FM-210 departs 09:50Z on platform 4 -> transfer 12m -> ready 09:28Z -> slack 22m
    // With high uncertainty (25m), candidate is nominally feasible (22 > 0) but tentative (22 - 25 <= 0)
    const next = findNextFeasibleService({
      journey: tight.journey,
      predictedArrival1: "2026-12-17T09:16:00Z",
      uncertaintyMin: 25,
      timetable: DEMO_TIMETABLE
    });

    expect(next?.service.serviceId).toBe("FM-210");
    expect(next?.slackMin).toBe(22);
    expect(next?.isTentativeDueToStaleData).toBe(true);
  });

  it("returns null when timetable is empty and never invents services", () => {
    const tight = SCENARIO_PRESETS.find((s) => s.id === "tight-connection")!;
    const next = findNextFeasibleService({
      journey: tight.journey,
      predictedArrival1: "2026-12-17T09:16:00Z",
      uncertaintyMin: 2,
      timetable: []
    });

    expect(next).toBeNull();
  });

  it("requires predictedArrival + transferNeededMin, skipping trains that depart too soon after arrival", () => {
    const tight = SCENARIO_PRESETS.find((s) => s.id === "tight-connection")!;
    // predictedArrival1 = 09:30Z, Leg 1 platform = "1".
    // FM-210 departs 09:50Z on platform "4" (different=8 + user=4 = 12 min -> ready 09:42Z -> +8 min slack).
    // If we insert a fixture departing 09:35Z on platform "4", it is after predictedArrival (09:30Z)
    // but BEFORE ready-to-board (09:42Z), so it must be skipped!
    const customTimetable = [
      {
        serviceId: "FM-TOO-CLOSE",
        lineName: "Northpine Regional",
        origin: "Frostwick Junction",
        destination: "Northpine Terminal",
        scheduledDeparture: "2026-12-17T09:35:00Z",
        scheduledArrival: "2026-12-17T10:20:00Z",
        platform: "4",
        dataMode: "DEMO_SIMULATED" as const
      },
      ...DEMO_TIMETABLE
    ];

    const next = findNextFeasibleService({
      journey: tight.journey,
      predictedArrival1: "2026-12-17T09:30:00Z",
      uncertaintyMin: 2,
      timetable: customTimetable
    });

    expect(next?.service.serviceId).toBe("FM-210");
    expect(next?.slackMin).toBe(8);
  });
});
