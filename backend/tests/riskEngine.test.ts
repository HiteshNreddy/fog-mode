import { describe, expect, it } from "vitest";
import type { JourneyInput } from "@fog-mode/shared";
import {
  evaluateConnectionRisk,
  RiskValidationError
} from "../src/core/riskEngine.js";

function makeJourney(overrides?: {
  leg1Platform?: string;
  leg2Platform?: string;
  delayMin?: number;
  userBufferMin?: number;
  arrival1?: string;
  departure2?: string;
}): JourneyInput {
  const leg1 = {
    serviceId: "FM-101",
    lineName: "Harbor Express",
    origin: "Harbor Central",
    destination: "Frostwick Junction",
    scheduledTime: overrides?.arrival1 ?? "2026-12-17T08:30:00Z",
    estimatedDelayMin: overrides?.delayMin ?? 0,
    ...(overrides?.leg1Platform !== undefined ? { platform: overrides.leg1Platform } : {})
  };

  const leg2 = {
    serviceId: "FM-204",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledTime: overrides?.departure2 ?? "2026-12-17T08:50:00Z",
    estimatedDelayMin: 0,
    ...(overrides?.leg2Platform !== undefined ? { platform: overrides.leg2Platform } : {})
  };

  return {
    userBufferMin: overrides?.userBufferMin ?? 4,
    leg1,
    leg2
  };
}

describe("riskEngine", () => {
  it("applies exact platform buffer rules (same=3, different=8, unknown=10)", () => {
    const same = evaluateConnectionRisk({
      journey: makeJourney({ leg1Platform: "2", leg2Platform: " 2 " }),
      lastUpdateAt: "2026-12-17T08:14:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(same.margins.platformRelation).toBe("same");
    expect(same.margins.platformBufferMin).toBe(3);
    expect(same.margins.transferNeededMin).toBe(7);

    const different = evaluateConnectionRisk({
      journey: makeJourney({ leg1Platform: "1", leg2Platform: "4" }),
      lastUpdateAt: "2026-12-17T08:14:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(different.margins.platformRelation).toBe("different");
    expect(different.margins.platformBufferMin).toBe(8);
    expect(different.margins.transferNeededMin).toBe(12);

    const unknown = evaluateConnectionRisk({
      journey: makeJourney({ leg1Platform: "1" }),
      lastUpdateAt: "2026-12-17T08:14:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(unknown.margins.platformRelation).toBe("unknown");
    expect(unknown.margins.platformBufferMin).toBe(10);
    expect(unknown.margins.transferNeededMin).toBe(14);
  });

  it("computes dataAgeMin and caps uncertaintyMin at 17 minutes", () => {
    const fresh = evaluateConnectionRisk({
      journey: makeJourney({ leg1Platform: "2", leg2Platform: "2" }),
      lastUpdateAt: "2026-12-17T08:15:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(fresh.margins.dataAgeMin).toBe(0);
    expect(fresh.margins.uncertaintyMin).toBe(2);

    const skewedFutureUpdate = evaluateConnectionRisk({
      journey: makeJourney({ leg1Platform: "2", leg2Platform: "2" }),
      lastUpdateAt: "2026-12-17T08:18:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(skewedFutureUpdate.margins.dataAgeMin).toBe(0);
    expect(skewedFutureUpdate.margins.uncertaintyMin).toBe(2);

    const nineMinOld = evaluateConnectionRisk({
      journey: makeJourney({ leg1Platform: "2", leg2Platform: "2" }),
      lastUpdateAt: "2026-12-17T08:06:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(nineMinOld.margins.dataAgeMin).toBe(9);
    expect(nineMinOld.margins.uncertaintyMin).toBe(5);

    const veryOld = evaluateConnectionRisk({
      journey: makeJourney({ leg1Platform: "2", leg2Platform: "2" }),
      lastUpdateAt: "2026-12-17T06:15:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(veryOld.margins.dataAgeMin).toBe(120);
    expect(veryOld.margins.uncertaintyMin).toBe(17);
  });

  it("classifies SAFE, AT_RISK, and MISSED on exact boundary conditions", () => {
    // transferNeededMin = 4 + 3 = 7 -> ready at 08:37 + delay. uncertainty = 2.
    // slackMin = 3 -> best=+5, worst=+1 -> SAFE
    const safeResult = evaluateConnectionRisk({
      journey: makeJourney({
        leg1Platform: "2",
        leg2Platform: "2",
        delayMin: 10
      }),
      lastUpdateAt: "2026-12-17T08:15:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(safeResult.margins.slackMin).toBe(3);
    expect(safeResult.margins.worstCaseSlackMin).toBe(1);
    expect(safeResult.state).toBe("SAFE");

    // delayMin = 11 -> slackMin = 2 -> worstCaseSlackMin = 0 -> AT_RISK
    const boundaryAtRisk = evaluateConnectionRisk({
      journey: makeJourney({
        leg1Platform: "2",
        leg2Platform: "2",
        delayMin: 11
      }),
      lastUpdateAt: "2026-12-17T08:15:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(boundaryAtRisk.margins.slackMin).toBe(2);
    expect(boundaryAtRisk.margins.worstCaseSlackMin).toBe(0);
    expect(boundaryAtRisk.margins.bestCaseSlackMin).toBe(4);
    expect(boundaryAtRisk.state).toBe("AT_RISK");

    // delayMin = 15 -> slackMin = -2 -> bestCaseSlackMin = 0 -> MISSED
    const boundaryMissed = evaluateConnectionRisk({
      journey: makeJourney({
        leg1Platform: "2",
        leg2Platform: "2",
        delayMin: 15
      }),
      lastUpdateAt: "2026-12-17T08:15:00Z",
      now: "2026-12-17T08:15:00Z"
    });
    expect(boundaryMissed.margins.slackMin).toBe(-2);
    expect(boundaryMissed.margins.bestCaseSlackMin).toBe(0);
    expect(boundaryMissed.state).toBe("MISSED");
  });

  it("ensures stale data alone produces AT_RISK rather than MISSED when slack is non-negative", () => {
    const staleButPositiveSlack = evaluateConnectionRisk({
      journey: makeJourney({
        leg1Platform: "2",
        leg2Platform: "2",
        delayMin: 3 // predicted arrival 08:33, ready 08:40, slack = +10
      }),
      lastUpdateAt: "2026-12-17T07:00:00Z", // 75 min old -> uncertainty = 17
      now: "2026-12-17T08:15:00Z"
    });

    expect(staleButPositiveSlack.margins.slackMin).toBe(10);
    expect(staleButPositiveSlack.margins.uncertaintyMin).toBe(17);
    expect(staleButPositiveSlack.margins.bestCaseSlackMin).toBe(27);
    expect(staleButPositiveSlack.margins.worstCaseSlackMin).toBe(-7);
    expect(staleButPositiveSlack.isStale).toBe(true);
    expect(staleButPositiveSlack.state).toBe("AT_RISK");
  });

  it("handles timezone-aware ISO timestamps across different offsets accurately", () => {
    // 08:30Z == 14:00+05:30; 08:50Z == 03:50-05:00
    const result = evaluateConnectionRisk({
      journey: makeJourney({
        leg1Platform: "2",
        leg2Platform: "2",
        arrival1: "2026-12-17T14:00:00+05:30",
        departure2: "2026-12-17T03:50:00-05:00",
        delayMin: 2
      }),
      lastUpdateAt: "2026-12-17T13:44:00+05:30",
      now: "2026-12-17T08:15:00Z"
    });

    expect(result.margins.dataAgeMin).toBe(1);
    expect(result.margins.slackMin).toBe(11);
    expect(result.state).toBe("SAFE");
  });

  it("rejects naive timestamps, rolled-over dates, negative inputs, and mismatched hubs", () => {
    expect(() =>
      evaluateConnectionRisk({
        journey: makeJourney({ arrival1: "2026-12-17T08:30:00" }),
        lastUpdateAt: "2026-12-17T08:14:00Z",
        now: "2026-12-17T08:15:00Z"
      })
    ).toThrow(RiskValidationError);

    expect(() =>
      evaluateConnectionRisk({
        journey: makeJourney({ arrival1: "2026-02-30T08:30:00Z" }),
        lastUpdateAt: "2026-12-17T08:14:00Z",
        now: "2026-12-17T08:15:00Z"
      })
    ).toThrow(RiskValidationError);

    expect(() =>
      evaluateConnectionRisk({
        journey: makeJourney({ delayMin: -1 }),
        lastUpdateAt: "2026-12-17T08:14:00Z",
        now: "2026-12-17T08:15:00Z"
      })
    ).toThrow(RiskValidationError);

    expect(() =>
      evaluateConnectionRisk({
        journey: makeJourney({ userBufferMin: -2 }),
        lastUpdateAt: "2026-12-17T08:14:00Z",
        now: "2026-12-17T08:15:00Z"
      })
    ).toThrow(RiskValidationError);

    const base = makeJourney();
    expect(() =>
      evaluateConnectionRisk({
        journey: {
          ...base,
          leg2: { ...base.leg2, origin: "Other Station" }
        },
        lastUpdateAt: "2026-12-17T08:14:00Z",
        now: "2026-12-17T08:15:00Z"
      })
    ).toThrow(RiskValidationError);

    expect(() =>
      evaluateConnectionRisk({
        journey: makeJourney({
          arrival1: "2026-12-17T09:00:00Z",
          departure2: "2026-12-17T08:50:00Z"
        }),
        lastUpdateAt: "2026-12-17T08:14:00Z",
        now: "2026-12-17T08:15:00Z"
      })
    ).toThrow(RiskValidationError);

    expect(() =>
      evaluateConnectionRisk({
        journey: makeJourney({
          arrival1: "2026-12-17T09:00:00Z",
          departure2: "2026-12-17T09:00:00Z"
        }),
        lastUpdateAt: "2026-12-17T08:14:00Z",
        now: "2026-12-17T08:15:00Z"
      })
    ).toThrow(RiskValidationError);
  });
});
