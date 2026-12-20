import type { ScenarioPreset } from "@fog-mode/shared";

export const DEMO_SCENARIOS_DATA_MODE = "DEMO_SIMULATED" as const;

function shiftIsoTimestamp(iso: string, offsetMs: number): string {
  const parsedMs = Date.parse(iso);
  if (!Number.isFinite(parsedMs)) {
    throw new Error(`Invalid ISO timestamp for rebasing: '${iso}'`);
  }
  return new Date(parsedMs + offsetMs).toISOString();
}

/**
 * Pure helper that shifts every timestamp in a scenario preset by a constant
 * offset so `scenario.now` aligns with `nowIso` while preserving every relative
 * gap (leg1 arrival, leg2 departure, lastUpdateAt). Does not mutate the input.
 */
export function rebaseScenarioToNow(scenario: ScenarioPreset, nowIso: string): ScenarioPreset {
  const scenarioNowMs = Date.parse(scenario.now);
  const targetNowMs = Date.parse(nowIso);
  if (!Number.isFinite(scenarioNowMs)) {
    throw new Error(`Invalid scenario.now timestamp: '${scenario.now}'`);
  }
  if (!Number.isFinite(targetNowMs)) {
    throw new Error(`Invalid target nowIso timestamp: '${nowIso}'`);
  }
  const offsetMs = targetNowMs - scenarioNowMs;

  return {
    ...scenario,
    now: new Date(targetNowMs).toISOString(),
    lastUpdateAt: shiftIsoTimestamp(scenario.lastUpdateAt, offsetMs),
    journey: {
      ...scenario.journey,
      leg1: {
        ...scenario.journey.leg1,
        scheduledTime: shiftIsoTimestamp(scenario.journey.leg1.scheduledTime, offsetMs)
      },
      leg2: {
        ...scenario.journey.leg2,
        scheduledTime: shiftIsoTimestamp(scenario.journey.leg2.scheduledTime, offsetMs)
      }
    }
  };
}

export const SCENARIO_PRESETS: readonly ScenarioPreset[] = [
  {
    id: "clear-morning",
    title: "Clear Morning",
    description:
      "Fresh telemetry, minor 2-minute delay, and same-platform transfer leave a comfortable margin.",
    expectedState: "SAFE",
    now: "2026-12-17T08:15:00Z",
    lastUpdateAt: "2026-12-17T08:14:00Z",
    journey: {
      userBufferMin: 4,
      leg1: {
        serviceId: "FM-101",
        lineName: "Harbor Express",
        origin: "Harbor Central",
        destination: "Frostwick Junction",
        scheduledTime: "2026-12-17T08:30:00Z",
        estimatedDelayMin: 2,
        platform: "2"
      },
      leg2: {
        serviceId: "FM-204",
        lineName: "Northpine Regional",
        origin: "Frostwick Junction",
        destination: "Northpine Terminal",
        scheduledTime: "2026-12-17T08:50:00Z",
        estimatedDelayMin: 0,
        platform: "2"
      }
    }
  },
  {
    id: "tight-connection",
    title: "Tight Connection",
    description:
      "Cross-platform transfer with a 6-minute delay leaves only 1 minute of slack, inside baseline uncertainty.",
    expectedState: "AT_RISK",
    now: "2026-12-17T09:05:00Z",
    lastUpdateAt: "2026-12-17T09:03:00Z",
    journey: {
      userBufferMin: 4,
      leg1: {
        serviceId: "FM-103",
        lineName: "Harbor Express",
        origin: "Harbor Central",
        destination: "Frostwick Junction",
        scheduledTime: "2026-12-17T09:10:00Z",
        estimatedDelayMin: 6,
        platform: "1"
      },
      leg2: {
        serviceId: "FM-208",
        lineName: "Northpine Regional",
        origin: "Frostwick Junction",
        destination: "Northpine Terminal",
        scheduledTime: "2026-12-17T09:29:00Z",
        estimatedDelayMin: 0,
        platform: "4"
      }
    }
  },
  {
    id: "heavy-delay",
    title: "Heavy Delay",
    description:
      "Severe 25-minute incoming delay pushes predicted arrival past the connecting train departure.",
    expectedState: "MISSED",
    now: "2026-12-17T10:15:00Z",
    lastUpdateAt: "2026-12-17T10:14:00Z",
    journey: {
      userBufferMin: 4,
      leg1: {
        serviceId: "FM-105",
        lineName: "Harbor Express",
        origin: "Harbor Central",
        destination: "Frostwick Junction",
        scheduledTime: "2026-12-17T10:10:00Z",
        estimatedDelayMin: 25,
        platform: "3"
      },
      leg2: {
        serviceId: "FM-212",
        lineName: "Northpine Regional",
        origin: "Frostwick Junction",
        destination: "Northpine Terminal",
        scheduledTime: "2026-12-17T10:30:00Z",
        estimatedDelayMin: 0,
        platform: "5"
      }
    }
  },
  {
    id: "old-observation",
    title: "Old Observation",
    description:
      "Nominal 6-minute slack looks sufficient, but 24-minute-old telemetry widens uncertainty to ±10 minutes.",
    expectedState: "AT_RISK",
    now: "2026-12-17T11:20:00Z",
    lastUpdateAt: "2026-12-17T10:56:00Z",
    journey: {
      userBufferMin: 4,
      leg1: {
        serviceId: "FM-107",
        lineName: "Harbor Express",
        origin: "Harbor Central",
        destination: "Frostwick Junction",
        scheduledTime: "2026-12-17T11:25:00Z",
        estimatedDelayMin: 3,
        platform: "2"
      },
      leg2: {
        serviceId: "FM-216",
        lineName: "Northpine Regional",
        origin: "Frostwick Junction",
        destination: "Northpine Terminal",
        scheduledTime: "2026-12-17T11:46:00Z",
        estimatedDelayMin: 0,
        platform: "4"
      }
    }
  },
  {
    id: "no-backup-service",
    title: "No Backup Service",
    description:
      "Late-night connection missed after the final scheduled departure on the corridor.",
    expectedState: "MISSED",
    now: "2026-12-17T22:55:00Z",
    lastUpdateAt: "2026-12-17T22:53:00Z",
    journey: {
      userBufferMin: 4,
      leg1: {
        serviceId: "FM-199",
        lineName: "Night Owl Express",
        origin: "Harbor Central",
        destination: "Frostwick Junction",
        scheduledTime: "2026-12-17T23:00:00Z",
        estimatedDelayMin: 22,
        platform: "1"
      },
      leg2: {
        serviceId: "FM-299",
        lineName: "Snowcap Last Shuttle",
        origin: "Frostwick Junction",
        destination: "Snowcap Ridge",
        scheduledTime: "2026-12-17T23:20:00Z",
        estimatedDelayMin: 0,
        platform: "2"
      }
    }
  }
];
