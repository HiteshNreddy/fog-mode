import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type {
  AlertEventRecord,
  EvaluateJourneyResponse,
  JourneyInput,
  ScenarioPreset,
  TripRecord
} from "@fog-mode/shared";
import { ConnectionPreview } from "../src/components/ConnectionPreview";
import { DemoControlsDrawer } from "../src/components/DemoControlsDrawer";
import { JourneyCreatorModal } from "../src/components/JourneyCreatorModal";
import {
  ACTIVE_TRIP_STORAGE_KEY,
  createTripSessionStore,
  type TripSessionApi,
  type TripSessionController,
  type TripStorageAdapter
} from "../src/hooks/useTripSession";
import {
  addMinutesToIsoIst,
  buildCreateTripPayload,
  formatIndianDateTime,
  formatIndianTime,
  isoToIstDateTimeLocal,
  istDateTimeLocalToIso,
  journeyToFormValues,
  scenarioToFormValues,
  validateJourneyForm
} from "../src/lib/journeyForm";

const DATA_SOURCE = {
  mode: "DEMO_SIMULATED",
  label: "DEMO_SIMULATED simulated rail feed",
  lastUpdateAt: "2026-12-17T06:01:00+05:30",
  fetchedAt: "2026-12-17T06:25:00+05:30",
  dataAgeMin: 24,
  isStale: true
} as const;

const SAMPLE_JOURNEY: JourneyInput = {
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
};

const SAMPLE_SCENARIOS: readonly ScenarioPreset[] = [
  {
    id: "clear-morning",
    title: "Clear Morning",
    description: "Fresh telemetry and same-platform transfer.",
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
  }
];

function makeMemoryStorage(initial?: Record<string, string>): TripStorageAdapter {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    }
  };
}

function makeController(overrides: Partial<TripSessionController> = {}): TripSessionController {
  return {
    hydrationStatus: "ready",
    backendOnline: true,
    offlineMode: false,
    activeTripId: "trp_indian",
    activeTrip: null,
    trips: [],
    scenarios: SAMPLE_SCENARIOS,
    alerts: [],
    newAlertIds: new Set(),
    lastDeduplicated: false,
    recoveryNotice: false,
    staleRecoveryNotice: null,
    lastError: null,
    simBusy: false,
    simFeedback: "idle",
    simError: null,
    monitorBusy: false,
    monitorFeedback: "idle",
    monitorError: null,
    lastMonitorResult: null,
    creatingTrip: false,
    createError: null,
    activeTab: "transfer",
    selectedPresetId: "at-risk-stale",
    delayInput: "3",
    feedAgeInput: "24",
    bootstrap: vi.fn(async () => {}),
    retryLastAction: vi.fn(async () => {}),
    selectTrip: vi.fn(async () => {}),
    createTrackedTrip: vi.fn(async () => null),
    createDemoTrip: vi.fn(async () => null),
    runSimulation: vi.fn(async () => {}),
    runMonitor: vi.fn(async () => {}),
    dismissStaleNotice: vi.fn(),
    dismissError: vi.fn(),
    clearCreateError: vi.fn(),
    setActiveTab: vi.fn(),
    setSelectedPresetId: vi.fn(),
    setDelayInput: vi.fn(),
    setFeedAgeInput: vi.fn(),
    ...overrides
  };
}

function makeAssessment(
  overrides: Partial<EvaluateJourneyResponse> = {}
): EvaluateJourneyResponse {
  return {
    state: "MISSED",
    summary: "Connection projected as missed.",
    margins: {
      platformRelation: "different",
      platformBufferMin: 8,
      userBufferMin: 4,
      transferNeededMin: 12,
      predictedArrival1: "2026-12-17T07:05:00+05:30",
      dataAgeMin: 24,
      uncertaintyMin: 10,
      slackMin: -26,
      bestCaseSlackMin: -16,
      worstCaseSlackMin: -36
    },
    reasons: [
      {
        code: "MISSED_CONNECTION",
        title: "Missed departure window",
        detail: "Leg 1 arrives after Leg 2 departure + buffer."
      }
    ],
    nextFeasibleService: null,
    dataSource: DATA_SOURCE,
    ...overrides
  };
}

describe("Milestone 5 Stage C: journey creation, validation, fallback & alerts", () => {
  it("validates required stations, service IDs, line names, and station matching inline", () => {
    const base = journeyToFormValues(SAMPLE_JOURNEY);
    const errors = validateJourneyForm({
      ...base,
      leg1Origin: "",
      leg1Destination: "Mysuru Junction",
      leg2Origin: "Hassan Junction",
      leg2Destination: " ",
      leg1ServiceId: "",
      leg1LineName: "",
      leg2ServiceId: "",
      leg2LineName: ""
    });

    expect(errors.leg1Origin).toBeTruthy();
    expect(errors.leg2Origin).toContain("must match");
    expect(errors.leg2Destination).toBeTruthy();
    expect(errors.leg1ServiceId).toBeTruthy();
    expect(errors.leg1LineName).toBeTruthy();
    expect(errors.leg2ServiceId).toBeTruthy();
    expect(errors.leg2LineName).toBeTruthy();
  });

  it("validates timezone-aware timestamps, journey chronological ordering, email, and numeric bounds", () => {
    const base = journeyToFormValues(SAMPLE_JOURNEY);

    const naiveTzErrors = validateJourneyForm({
      ...base,
      leg1ScheduledTime: "2026-12-17T06:30:00",
      leg2ScheduledTime: "2026-02-30T07:00:00+05:30",
      leg1EstimatedDelayMin: "-2",
      userBufferMin: "-1",
      alertEmail: "invalid-email"
    });
    expect(naiveTzErrors.leg1ScheduledTime).toContain("timezone-aware");
    expect(naiveTzErrors.leg2ScheduledTime).toContain("valid timezone-aware");
    expect(naiveTzErrors.leg1EstimatedDelayMin).toContain("0 or more");
    expect(naiveTzErrors.userBufferMin).toContain("0 or more");
    expect(naiveTzErrors.alertEmail).toContain("valid alert email");

    const reversedOrderErrors = validateJourneyForm({
      ...base,
      leg1ScheduledTime: "2026-12-17T07:30:00+05:30",
      leg2ScheduledTime: "2026-12-17T07:10:00+05:30"
    });
    expect(reversedOrderErrors.leg2ScheduledTime).toContain("strictly after");

    const mismatchPlatformErrors = validateJourneyForm({
      ...base,
      platformRelation: "same",
      leg1Platform: "2",
      leg2Platform: "4"
    });
    expect(mismatchPlatformErrors.platformRelation).toContain("must match");
  });

  it("builds a complete CreateTripRequest payload from custom form fields and handles edited presets", () => {
    const customValues = journeyToFormValues(
      {
        ...SAMPLE_JOURNEY,
        userBufferMin: 6,
        leg1: { ...SAMPLE_JOURNEY.leg1, estimatedDelayMin: 5, platform: "1" },
        leg2: { ...SAMPLE_JOURNEY.leg2, platform: "3" }
      },
      { alertEmail: "ops@fogmode.in" }
    );
    const customPayload = buildCreateTripPayload(customValues, SAMPLE_SCENARIOS);
    expect(customPayload.journey.leg1.serviceId).toBe("FM-165");
    expect(customPayload.journey.leg2.serviceId).toBe("FM-268");
    expect(customPayload.journey.leg1.estimatedDelayMin).toBe(5);
    expect(customPayload.journey.leg1.platform).toBe("1");
    expect(customPayload.journey.leg2.platform).toBe("3");
    expect(customPayload.alertEmail).toBe("ops@fogmode.in");
    expect(customPayload.scenarioId).toBeUndefined();

    // Selecting scenario preset keeps scenarioId and rebases timestamps relative to nowMs
    const presetNowMs = Date.parse("2026-12-18T10:00:00.000Z");
    const presetValues = scenarioToFormValues(SAMPLE_SCENARIOS[0]!);
    const unmodifiedPayload = buildCreateTripPayload(presetValues, SAMPLE_SCENARIOS, presetNowMs);
    expect(unmodifiedPayload.scenarioId).toBe("clear-morning");
    expect(unmodifiedPayload.now).toBe("2026-12-18T10:00:00.000Z");
    expect(unmodifiedPayload.lastUpdateAt).toBe("2026-12-18T09:59:00.000Z");
    expect(unmodifiedPayload.journey.leg1.scheduledTime).toBe("2026-12-18T10:15:00.000Z");
    expect(unmodifiedPayload.journey.leg2.scheduledTime).toBe("2026-12-18T10:35:00.000Z");

    // Editing a preset field (delay 2 -> 9) drops scenarioId so backend evaluates edited delay
    const editedPresetPayload = buildCreateTripPayload(
      { ...presetValues, leg1EstimatedDelayMin: "9" },
      SAMPLE_SCENARIOS
    );
    expect(editedPresetPayload.scenarioId).toBeUndefined();
    expect(editedPresetPayload.journey.leg1.estimatedDelayMin).toBe(9);

    // Custom future-scheduled journeys use wall-clock now & fresh telemetry rather than historical offsets
    const nowMs = Date.parse("2026-12-18T08:00:00Z");
    const futurePayload = buildCreateTripPayload(
      {
        ...customValues,
        leg1ScheduledTime: "2026-12-18T08:30:00Z",
        leg2ScheduledTime: "2026-12-18T08:51:00Z"
      },
      SAMPLE_SCENARIOS,
      nowMs
    );
    expect(futurePayload.now).toBe("2026-12-18T08:00:00.000Z");
    expect(futurePayload.lastUpdateAt).toBe("2026-12-18T07:58:00.000Z");
  });

  it("renders JourneyCreatorModal with DEMO_SIMULATED scenario presets and all Leg 1/Leg 2 inputs", () => {
    const html = renderToStaticMarkup(
      <JourneyCreatorModal
        open={true}
        activeJourney={SAMPLE_JOURNEY}
        activeAlertEmail="rail@fogmode.in"
        scenarios={SAMPLE_SCENARIOS}
        creating={false}
        serverError={null}
        onClose={() => {}}
        onSubmitPayload={async () => true}
      />
    );

    expect(html).toContain("Sample trips · Demo data");
    expect(html).toContain("Clear Morning");
    expect(html).toContain("Change station (arrival)");
    expect(html).toContain("Train number / ID");
    expect(html).toContain("Arrives at Transfer");
    expect(html).toContain("Departs Transfer");
    expect(html).toContain("Buffer &amp; alert settings");
    expect(html).toMatch(/type="time" class="fm-field__control fm-mono-data" value="\d{2}:\d{2}"/);
    expect(html).not.toContain("+05:30\"");

    // IST datetime-local conversion helpers preserve valid +05:30 ISO-8601 output
    expect(isoToIstDateTimeLocal("2026-12-17T01:00:00Z")).toBe("2026-12-17T06:30");
    expect(istDateTimeLocalToIso("2026-12-17T06:30")).toBe("2026-12-17T06:30:00+05:30");
    expect(addMinutesToIsoIst("2026-12-17T06:30:00+05:30", 25)).toBe("2026-12-17T06:55:00+05:30");
  });

  it("surfaces tentative stale-telemetry warning and next-service reason, never claiming tentative backup is guaranteed", () => {
    const evaluation = makeAssessment({
      state: "MISSED",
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
        slackMin: 8,
        transferNeededMin: 7,
        isTentativeDueToStaleData: true,
        reason: "Earliest later train with +8 min nominal slack, though ±10 min uncertainty overlaps transfer."
      }
    });

    const trip: TripRecord = {
      tripId: "trp_tentative",
      journey: SAMPLE_JOURNEY,
      currentDelayMin: 18,
      active: true,
      stateEpoch: 1,
      assessment: evaluation,
      createdAt: "2026-12-17T06:10:00+05:30",
      updatedAt: "2026-12-17T06:25:00+05:30"
    };

    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={makeController({ activeTripId: trip.tripId, activeTrip: trip })}
      />
    );

    expect(html).toContain("Not guaranteed · Out of date");
    expect(html).toContain("check station boards before counting on this backup train");
    expect(html).toContain("FM-272");
  });

  it("renders explicit non-fabricated fallback message when no feasible backup service exists", () => {
    const trip: TripRecord = {
      tripId: "trp_nobackup",
      journey: SAMPLE_JOURNEY,
      currentDelayMin: 35,
      active: true,
      stateEpoch: 1,
      assessment: makeAssessment({ nextFeasibleService: null }),
      createdAt: "2026-12-17T06:10:00+05:30",
      updatedAt: "2026-12-17T06:25:00+05:30"
    };

    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={makeController({ activeTripId: trip.tripId, activeTrip: trip })}
      />
    );

    expect(html).toContain("No backup train found");
    expect(html).toContain("No later train in this demo schedule leaves in time");
  });

  it("formats IST timestamps and renders full alert details after session restoration", async () => {
    expect(formatIndianTime("2026-12-17T07:20:00+05:30")).toBe("07:20 IST");
    expect(formatIndianDateTime("2026-12-17T00:55:00Z")).toBe("17 Dec, 06:25 IST");

    const restoredAlert: AlertEventRecord = {
      alertId: "alrt_1",
      tripId: "trp_restored",
      idempotencyKey: "trp_restored:0:AT_RISK->MISSED",
      previousState: "AT_RISK",
      currentState: "MISSED",
      transitionType: "ESCALATION_TO_MISSED",
      summary: "Connection projected as missed after +22 min delay.",
      notificationStatus: "RECORDED_LOCAL",
      notificationDetail: "Alert stored for ops@fogmode.in (local Stage C mode).",
      dataSourceMode: "DEMO_SIMULATED",
      createdAt: "2026-12-17T00:55:00Z"
    };

    const restoredTrip: TripRecord = {
      tripId: "trp_restored",
      journey: SAMPLE_JOURNEY,
      alertEmail: "ops@fogmode.in",
      currentDelayMin: 22,
      active: true,
      stateEpoch: 1,
      assessment: makeAssessment(),
      createdAt: "2026-12-17T00:50:00Z",
      updatedAt: "2026-12-17T00:55:00Z"
    };

    const api: TripSessionApi = {
      checkBackendHealth: vi.fn(async () => ({
        status: "ok" as const,
        service: "fog-mode-backend" as const,
        dataMode: "DEMO_SIMULATED" as const,
        timestamp: "2026-12-17T00:55:00Z"
      })),
      fetchScenarios: vi.fn(async () => ({
        scenarios: SAMPLE_SCENARIOS,
        dataSource: DATA_SOURCE
      })),
      listBackendTrips: vi.fn(async () => ({
        trips: [restoredTrip],
        dataSource: DATA_SOURCE
      })),
      getBackendTrip: vi.fn(async () => ({
        trip: restoredTrip,
        alerts: [restoredAlert],
        dataSource: DATA_SOURCE
      })),
      createBackendTrip: vi.fn(async (req) => ({
        trip: { ...restoredTrip, ...(req.alertEmail ? { alertEmail: req.alertEmail } : {}) },
        alerts: [],
        dataSource: DATA_SOURCE
      })),
      simulateBackendTrip: vi.fn(async () => ({
        trip: restoredTrip,
        alertEmitted: restoredAlert,
        deduplicated: false,
        dataSource: DATA_SOURCE
      })),
      runBackendMonitor: vi.fn(async () => ({
        evaluatedCount: 1,
        transitionsDetected: 0,
        alertsRecorded: 0,
        duplicatesSuppressed: 1,
        evaluatedAt: "2026-12-17T00:56:00Z",
        dataSource: DATA_SOURCE
      }))
    };

    const store = createTripSessionStore({
      api,
      storage: makeMemoryStorage({ [ACTIVE_TRIP_STORAGE_KEY]: "trp_restored" })
    });
    await store.bootstrap();
    store.setActiveTab("alerts");

    const controller: TripSessionController = {
      ...store.getSnapshot(),
      bootstrap: store.bootstrap,
      retryLastAction: store.retryLastAction,
      selectTrip: store.selectTrip,
      createTrackedTrip: store.createTrackedTrip,
      createDemoTrip: store.createDemoTrip,
      runSimulation: store.runSimulation,
      runMonitor: store.runMonitor,
      dismissStaleNotice: store.dismissStaleNotice,
      dismissError: store.dismissError,
      clearCreateError: store.clearCreateError,
      setActiveTab: store.setActiveTab,
      setSelectedPresetId: store.setSelectedPresetId,
      setDelayInput: store.setDelayInput,
      setFeedAgeInput: store.setFeedAgeInput
    };

    const html = renderToStaticMarkup(
      <DemoControlsDrawer
        open={true}
        onClose={() => {}}
        session={controller}
      />
    );

    expect(html).toContain("17 Dec, 06:25 IST");
    expect(html).toContain("Connection missed");
    expect(html).toContain("Saved locally");
  });
});
