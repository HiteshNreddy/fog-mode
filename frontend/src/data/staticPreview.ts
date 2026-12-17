import type { EvaluateJourneyResponse, JourneyInput } from "@fog-mode/shared";

export interface StaticPreviewSample {
  readonly scenarioTitle: string;
  readonly corridorLabel: string;
  readonly seasonNote: string;
  readonly journey: JourneyInput;
  readonly evaluation: EvaluateJourneyResponse;
}

/**
 * Static, clearly labelled DEMO_SIMULATED Indian railway winter fixture
 * for visual preview only. Illustrative demo scenario—not live railway operations.
 */
export const STATIC_PREVIEW_SAMPLE: StaticPreviewSample = {
  scenarioTitle:
    "Illustrative Demo Scenario — Winter Fog Delay & Stale Telemetry",
  corridorLabel: "Bengaluru City → Mysuru Junction → Mangaluru Central",
  seasonNote: "WINTER FOG DISPATCH · ILLUSTRATIVE DEMO",
  journey: {
    userBufferMin: 4,
    leg1: {
      serviceId: "FM-165",
      lineName: "Kaveri Express",
      origin: "Bengaluru City",
      destination: "Mysuru Junction",
      scheduledTime: "2026-12-17T06:30:00+05:30",
      estimatedDelayMin: 3,
      platform: "2"
    },
    leg2: {
      serviceId: "FM-268",
      lineName: "Western Ghats Express",
      origin: "Mysuru Junction",
      destination: "Mangaluru Central",
      scheduledTime: "2026-12-17T06:51:00+05:30",
      estimatedDelayMin: 0,
      platform: "4"
    }
  },
  evaluation: {
    state: "AT_RISK",
    summary:
      "Connection at risk due to stale data uncertainty (worst-case slack -4 min).",
    margins: {
      platformRelation: "different",
      platformBufferMin: 8,
      userBufferMin: 4,
      transferNeededMin: 12,
      predictedArrival1: "2026-12-17T06:33:00+05:30",
      dataAgeMin: 24,
      uncertaintyMin: 10,
      slackMin: 6,
      bestCaseSlackMin: 16,
      worstCaseSlackMin: -4
    },
    reasons: [
      {
        code: "TRANSFER_REQUIREMENT",
        title: "Transfer requirement",
        detail:
          "12 min needed at Mysuru Junction (4 min user buffer + 8 min different platform buffer)."
      },
      {
        code: "LEG1_DELAY",
        title: "Incoming train delay",
        detail:
          "Kaveri Express (Leg 1) carries an estimated +3 min winter fog delay."
      },
      {
        code: "DATA_UNCERTAINTY",
        title: "Stale telemetry uncertainty",
        detail:
          "Last observation is 24 min old, expanding uncertainty to ±10 min."
      },
      {
        code: "CONNECTION_SLACK",
        title: "Tight or uncertain margin",
        detail:
          "Nominal slack before Western Ghats Express is 6 min, but worst-case slack drops to -4 min under ±10 min uncertainty."
      }
    ],
    nextFeasibleService: {
      service: {
        serviceId: "FM-272",
        lineName: "Western Ghats Express (Next Service)",
        origin: "Mysuru Junction",
        destination: "Mangaluru Central",
        scheduledDeparture: "2026-12-17T07:20:00+05:30",
        scheduledArrival: "2026-12-17T13:45:00+05:30",
        platform: "2",
        dataMode: "DEMO_SIMULATED"
      },
      slackMin: 40,
      transferNeededMin: 7,
      isTentativeDueToStaleData: false,
      reason:
        "Earliest later service to Mangaluru Central with 40 min nominal slack (7 min same-platform transfer required)."
    },
    dataSource: {
      mode: "DEMO_SIMULATED",
      label:
        "Simulated Rail Telemetry (Illustrative Demo Fixture — Not Live Operations)",
      lastUpdateAt: "2026-12-17T06:01:00+05:30",
      fetchedAt: "2026-12-17T06:25:00+05:30",
      dataAgeMin: 24,
      isStale: true
    }
  }
};
