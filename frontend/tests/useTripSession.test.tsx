import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AlertEventRecord,
  EvaluateJourneyResponse,
  JourneyInput,
  MonitorRunResult,
  ScenarioPreset,
  TripRecord
} from "@fog-mode/shared";
import { ConnectionPreview } from "../src/components/ConnectionPreview";
import {
  ACTIVE_TRIP_STORAGE_KEY,
  createTripSessionStore,
  useTripSession,
  type TripSessionApi,
  type TripSessionController,
  type TripStorageAdapter
} from "../src/hooks/useTripSession";
import { BackendApiError } from "../src/lib/fogModeApi";

function makeMemoryStorage(initial?: Record<string, string>): {
  adapter: TripStorageAdapter;
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    data,
    adapter: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
      removeItem: (key) => {
        data.delete(key);
      }
    }
  };
}

const DATA_SOURCE = {
  mode: "DEMO_SIMULATED",
  label: "DEMO_SIMULATED simulated rail feed",
  lastUpdateAt: "2026-12-17T06:01:00+05:30",
  fetchedAt: "2026-12-17T06:25:00+05:30",
  dataAgeMin: 24,
  isStale: true
} as const;

const INDIAN_JOURNEY: JourneyInput = {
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

function makeAssessment(
  state: "SAFE" | "AT_RISK" | "MISSED",
  worstCaseSlackMin: number
): EvaluateJourneyResponse {
  return {
    state,
    summary: `Status ${state} (${worstCaseSlackMin} min worst-case slack).`,
    margins: {
      platformRelation: "different",
      platformBufferMin: 8,
      userBufferMin: 4,
      transferNeededMin: 12,
      predictedArrival1: "2026-12-17T06:33:00+05:30",
      dataAgeMin: state === "AT_RISK" ? 24 : 2,
      uncertaintyMin: state === "AT_RISK" ? 10 : 2,
      slackMin: state === "MISSED" ? -9 : 6,
      bestCaseSlackMin: state === "MISSED" ? -7 : 16,
      worstCaseSlackMin
    },
    reasons: [
      {
        code: "CONNECTION_SLACK",
        title: "Connection slack check",
        detail: `Worst-case slack is ${worstCaseSlackMin} min.`
      }
    ],
    nextFeasibleService: null,
    dataSource: DATA_SOURCE
  };
}

function makeTrip(
  tripId = "trip-indian-1",
  state: "SAFE" | "AT_RISK" | "MISSED" = "AT_RISK",
  delayMin = 3
): TripRecord {
  return {
    tripId,
    journey: INDIAN_JOURNEY,
    currentDelayMin: delayMin,
    active: true,
    stateEpoch: 1,
    assessment: makeAssessment(state, state === "MISSED" ? -11 : state === "AT_RISK" ? -4 : 7),
    createdAt: "2026-12-17T06:10:00+05:30",
    updatedAt: "2026-12-17T06:25:00+05:30"
  };
}

function makeAlert(
  alertId: string,
  previousState: "SAFE" | "AT_RISK" | "MISSED",
  currentState: "SAFE" | "AT_RISK" | "MISSED",
  tripId = "trip-indian-1"
): AlertEventRecord {
  return {
    alertId,
    tripId,
    idempotencyKey: `${tripId}:1:${previousState}->${currentState}`,
    previousState,
    currentState,
    transitionType:
      currentState === "SAFE"
        ? "RECOVERY_TO_SAFE"
        : currentState === "MISSED"
          ? "ESCALATION_TO_MISSED"
          : "ESCALATION_TO_AT_RISK",
    summary: `Transition ${previousState} -> ${currentState}`,
    notificationStatus: "RECORDED_LOCAL",
    notificationDetail: "Recorded in local Milestone 3 store",
    dataSourceMode: "DEMO_SIMULATED",
    createdAt: "2026-12-17T06:25:00+05:30"
  };
}

function makeApi(overrides: Partial<TripSessionApi> = {}): TripSessionApi {
  const sampleScenario: ScenarioPreset = {
    id: "clear-morning",
    title: "Clear Morning",
    description: "Nominal winter run",
    journey: INDIAN_JOURNEY,
    lastUpdateAt: "2026-12-17T06:24:00+05:30",
    now: "2026-12-17T06:25:00+05:30",
    expectedState: "AT_RISK"
  };

  return {
    checkBackendHealth: vi.fn(async () => ({
      status: "ok" as const,
      service: "fog-mode-backend" as const,
      dataMode: "DEMO_SIMULATED" as const,
      timestamp: "2026-12-17T06:25:00+05:30"
    })),
    fetchScenarios: vi.fn(async () => ({
      scenarios: [sampleScenario],
      dataSource: DATA_SOURCE
    })),
    listBackendTrips: vi.fn(async () => ({
      trips: [],
      dataSource: DATA_SOURCE
    })),
    getBackendTrip: vi.fn(async (tripId: string) => ({
      trip: makeTrip(tripId),
      alerts: [],
      dataSource: DATA_SOURCE
    })),
    createBackendTrip: vi.fn(async () => ({
      trip: makeTrip("trip-created-1"),
      alerts: [],
      dataSource: DATA_SOURCE
    })),
    simulateBackendTrip: vi.fn(async (tripId: string, req) => ({
      trip: makeTrip(tripId, req.delayMin >= 15 ? "MISSED" : "SAFE", req.delayMin),
      alertEmitted: makeAlert("alert-sim-1", "AT_RISK", req.delayMin >= 15 ? "MISSED" : "SAFE", tripId),
      deduplicated: false,
      dataSource: DATA_SOURCE
    })),
    runBackendMonitor: vi.fn(async (): Promise<MonitorRunResult> => ({
      evaluatedCount: 1,
      transitionsDetected: 1,
      alertsRecorded: 1,
      duplicatesSuppressed: 0,
      evaluatedAt: "2026-12-17T06:26:00+05:30",
      dataSource: DATA_SOURCE
    })),
    ...overrides
  };
}

function toController(store: ReturnType<typeof createTripSessionStore>): TripSessionController {
  return {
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
}

describe("useTripSession lifecycle and recovery (Stage B)", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("hydrates health, scenarios, and an empty trip list cleanly without breaking the hero", async () => {
    const storage = makeMemoryStorage();
    const api = makeApi();
    const store = createTripSessionStore({ api, storage: storage.adapter });

    await store.bootstrap();
    const snap = store.getSnapshot();

    expect(snap.backendOnline).toBe(true);
    expect(snap.offlineMode).toBe(false);
    expect(snap.hydrationStatus).toBe("empty");
    expect(snap.scenarios).toHaveLength(1);
    expect(snap.trips).toEqual([]);
    expect(snap.activeTrip).toBeNull();
    expect(api.getBackendTrip).not.toHaveBeenCalled();

    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );
    expect(html).toContain("No active tracked trips on backend");
    expect(html).toContain("Bengaluru City");
    expect(html).toContain("STATIC ILLUSTRATIVE PREVIEW");
  });

  it("restores saved active trip ID, evaluation, and chronological alert history across simulated reload", async () => {
    const storage = makeMemoryStorage();
    const createdTrip = makeTrip("trip-persisted-9", "AT_RISK", 5);
    const alertOld = makeAlert("alert-1", "SAFE", "AT_RISK", "trip-persisted-9");
    const alertNew = makeAlert("alert-2", "AT_RISK", "MISSED", "trip-persisted-9");

    const api1 = makeApi({
      createBackendTrip: vi.fn(async () => ({
        trip: createdTrip,
        alerts: [],
        dataSource: DATA_SOURCE
      }))
    });
    const store1 = createTripSessionStore({ api: api1, storage: storage.adapter });
    await store1.bootstrap();
    await store1.createDemoTrip();

    // Verify ONLY the ID string is saved in sessionStorage, never full trip/alerts JSON
    expect(storage.data.get(ACTIVE_TRIP_STORAGE_KEY)).toBe("trip-persisted-9");
    expect(storage.data.size).toBe(1);

    // Simulate page reload with fresh store + same sessionStorage adapter
    const reloadedTrip = makeTrip("trip-persisted-9", "MISSED", 18);
    const api2 = makeApi({
      listBackendTrips: vi.fn(async () => ({
        trips: [reloadedTrip],
        dataSource: DATA_SOURCE
      })),
      getBackendTrip: vi.fn(async () => ({
        trip: reloadedTrip,
        alerts: [alertOld, alertNew],
        dataSource: DATA_SOURCE
      }))
    });
    const store2 = createTripSessionStore({ api: api2, storage: storage.adapter });
    await store2.bootstrap();

    const restored = store2.getSnapshot();
    expect(api2.getBackendTrip).toHaveBeenCalledWith("trip-persisted-9");
    expect(restored.hydrationStatus).toBe("ready");
    expect(restored.activeTripId).toBe("trip-persisted-9");
    expect(restored.activeTrip?.assessment.state).toBe("MISSED");
    expect(restored.delayInput).toBe("18");
    expect(restored.alerts.map((a) => a.alertId)).toEqual(["alert-2", "alert-1"]);
    // Restored historical alerts should not animate as brand new
    expect(restored.newAlertIds.size).toBe(0);
  });

  it("clears stale active trip ID and recovers gracefully when backend returns 404 TRIP_NOT_FOUND", async () => {
    const storage = makeMemoryStorage({
      [ACTIVE_TRIP_STORAGE_KEY]: "trip-gone-404"
    });
    const api = makeApi({
      getBackendTrip: vi.fn(async () => {
        throw new BackendApiError(404, "TRIP_NOT_FOUND", "Trip trip-gone-404 not found.");
      })
    });
    const store = createTripSessionStore({ api, storage: storage.adapter });

    await store.bootstrap();
    const snap = store.getSnapshot();

    expect(storage.data.get(ACTIVE_TRIP_STORAGE_KEY)).toBeUndefined();
    expect(snap.activeTripId).toBeNull();
    expect(snap.activeTrip).toBeNull();
    expect(snap.alerts).toEqual([]);
    expect(snap.hydrationStatus).toBe("empty");
    expect(snap.staleRecoveryNotice?.expiredTripId).toBe("trip-gone-404");

    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );
    expect(html).toContain("Saved trip session cleared (404 TRIP_NOT_FOUND)");
    expect(html).toContain("Start New Tracked Trip");
  });

  it("preserves last known trip and alert state in read-only mode when backend returns 503", async () => {
    const storage = makeMemoryStorage({
      [ACTIVE_TRIP_STORAGE_KEY]: "trip-live-1"
    });
    const initialTrip = makeTrip("trip-live-1", "AT_RISK", 3);
    const initialAlert = makeAlert("alert-existing", "SAFE", "AT_RISK", "trip-live-1");

    const api = makeApi({
      listBackendTrips: vi.fn(async () => ({
        trips: [initialTrip],
        dataSource: DATA_SOURCE
      })),
      getBackendTrip: vi.fn(async () => ({
        trip: initialTrip,
        alerts: [initialAlert],
        dataSource: DATA_SOURCE
      })),
      simulateBackendTrip: vi.fn(async () => {
        throw new BackendApiError(
          503,
          "BACKEND_UNREACHABLE",
          "Local backend API (/api) is currently unreachable."
        );
      })
    });

    const store = createTripSessionStore({ api, storage: storage.adapter });
    await store.bootstrap();
    await store.runSimulation(18, 6);

    const snap = store.getSnapshot();
    expect(snap.offlineMode).toBe(true);
    expect(snap.backendOnline).toBe(false);
    expect(snap.activeTrip?.tripId).toBe("trip-live-1");
    expect(snap.alerts).toHaveLength(1);
    expect(snap.lastError?.statusCode).toBe(503);

    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );
    expect(html).toContain("Backend unreachable · Read-only mode (503)");
    expect(html).toContain("OFFLINE · READ-ONLY (503)");
  });

  it("runs monitor sweep and refreshes active trip, assessment, and alert history", async () => {
    const storage = makeMemoryStorage({
      [ACTIVE_TRIP_STORAGE_KEY]: "trip-mon-1"
    });
    const beforeTrip = makeTrip("trip-mon-1", "SAFE", 0);
    const afterTrip = makeTrip("trip-mon-1", "AT_RISK", 6);
    const newMonitorAlert = makeAlert("alert-mon-2", "SAFE", "AT_RISK", "trip-mon-1");

    const getBackendTrip = vi
      .fn()
      .mockResolvedValueOnce({
        trip: beforeTrip,
        alerts: [],
        dataSource: DATA_SOURCE
      })
      .mockResolvedValueOnce({
        trip: afterTrip,
        alerts: [newMonitorAlert],
        dataSource: DATA_SOURCE
      });

    const api = makeApi({
      listBackendTrips: vi.fn(async () => ({
        trips: [beforeTrip],
        dataSource: DATA_SOURCE
      })),
      getBackendTrip
    });

    const store = createTripSessionStore({ api, storage: storage.adapter });
    await store.bootstrap();
    expect(store.getSnapshot().activeTrip?.assessment.state).toBe("SAFE");

    await store.runMonitor();
    const snap = store.getSnapshot();

    expect(api.runBackendMonitor).toHaveBeenCalledTimes(1);
    expect(getBackendTrip).toHaveBeenCalledTimes(2);
    expect(snap.activeTrip?.assessment.state).toBe("AT_RISK");
    expect(snap.alerts.map((a) => a.alertId)).toEqual(["alert-mon-2"]);
    expect(snap.newAlertIds.has("alert-mon-2")).toBe(true);
    expect(snap.lastMonitorResult?.alertsRecorded).toBe(1);
  });

  it("supports 504 timeout error display and retry recovery without discarding active trip", async () => {
    const storage = makeMemoryStorage({
      [ACTIVE_TRIP_STORAGE_KEY]: "trip-timeout-1"
    });
    const savedTrip = makeTrip("trip-timeout-1", "AT_RISK", 3);
    const runBackendMonitor = vi
      .fn()
      .mockRejectedValueOnce(new BackendApiError(504, "TIMEOUT", "Backend request timed out."))
      .mockResolvedValueOnce({
        evaluatedCount: 1,
        transitionsDetected: 0,
        alertsRecorded: 0,
        duplicatesSuppressed: 1,
        evaluatedAt: "2026-12-17T06:28:00+05:30",
        dataSource: DATA_SOURCE
      });

    const api = makeApi({
      listBackendTrips: vi.fn(async () => ({
        trips: [savedTrip],
        dataSource: DATA_SOURCE
      })),
      getBackendTrip: vi.fn(async () => ({
        trip: savedTrip,
        alerts: [],
        dataSource: DATA_SOURCE
      })),
      runBackendMonitor
    });

    const store = createTripSessionStore({ api, storage: storage.adapter });
    await store.bootstrap();
    await store.runMonitor();

    expect(store.getSnapshot().lastError?.statusCode).toBe(504);
    expect(store.getSnapshot().activeTrip?.tripId).toBe("trip-timeout-1");

    const timeoutHtml = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );
    expect(timeoutHtml).toContain("Backend request timed out (504)");
    expect(timeoutHtml).toContain("Retry Request");

    await store.retryLastAction();
    expect(store.getSnapshot().lastError).toBeNull();
    expect(store.getSnapshot().lastMonitorResult?.duplicatesSuppressed).toBe(1);
  });

  it("renders initial LoadingState cleanly while bootstrap is in progress and preserves state across tab switches", () => {
    const storage = makeMemoryStorage();
    const store = createTripSessionStore({
      api: makeApi(),
      storage: storage.adapter,
      initialHydrationStatus: "loading"
    });

    store.setActiveTab("alerts");
    expect(store.getSnapshot().activeTab).toBe("alerts");

    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );

    expect(html).toContain("Restoring active trip session from local backend...");
    expect(html).toContain('aria-busy="true"');
    // Alerts tab stays active when rendered with preserved session state
    expect(html).toContain("Run Monitor Sweep");
  });

  it("uses current-relative timestamps for interactive demo trips while preserving historical fixture simulation", async () => {
    const createBackendTrip = vi.fn(async (req) => ({
      trip: {
        ...makeTrip("trip-relative-1", "AT_RISK", req.journey.leg1.estimatedDelayMin),
        journey: req.journey
      },
      alerts: [],
      dataSource: DATA_SOURCE
    }));
    const simulateBackendTrip = vi.fn(async (tripId: string, req) => ({
      trip: makeTrip(tripId, "SAFE", req.delayMin),
      alertEmitted: makeAlert("alert-rel-1", "AT_RISK", "SAFE", tripId),
      deduplicated: false,
      dataSource: DATA_SOURCE
    }));

    const store = createTripSessionStore({
      api: makeApi({ createBackendTrip, simulateBackendTrip }),
      storage: makeMemoryStorage().adapter
    });

    const beforeCreateMs = Date.now();
    await store.createDemoTrip();
    const createdPayload = createBackendTrip.mock.calls[0]![0];
    const leg1Ms = Date.parse(createdPayload.journey.leg1.scheduledTime);
    const leg2Ms = Date.parse(createdPayload.journey.leg2.scheduledTime);
    const lastUpdateMs = Date.parse(createdPayload.lastUpdateAt!);

    // Scheduled legs are anchored in the future (~+30m / +51m) so AWS monitor will not archive them
    expect(leg1Ms).toBeGreaterThan(beforeCreateMs + 25 * 60_000);
    expect(Math.round((leg2Ms - leg1Ms) / 60_000)).toBe(21);
    expect(Math.round((leg1Ms - lastUpdateMs) / 60_000)).toBe(54);

    // Simulating on a current/future interactive trip uses current wall clock rather than 2026-12-17
    await store.runSimulation(0, 1);
    const interactiveSimReq = simulateBackendTrip.mock.calls[0]![1];
    expect(Date.parse(interactiveSimReq.now!)).toBeGreaterThanOrEqual(beforeCreateMs);

    // Simulating on an explicit historical 2026-12-17 trip preserves deterministic historical fetchedAt
    const historicalStore = createTripSessionStore({
      api: makeApi({
        listBackendTrips: vi.fn(async () => ({
          trips: [makeTrip("trip-hist-1", "AT_RISK", 3)],
          dataSource: DATA_SOURCE
        })),
        getBackendTrip: vi.fn(async () => ({
          trip: makeTrip("trip-hist-1", "AT_RISK", 3),
          alerts: [],
          dataSource: DATA_SOURCE
        })),
        simulateBackendTrip
      }),
      storage: makeMemoryStorage({ [ACTIVE_TRIP_STORAGE_KEY]: "trip-hist-1" }).adapter
    });
    await historicalStore.bootstrap();
    await historicalStore.runSimulation(0, 1);
    const historicalSimReq = simulateBackendTrip.mock.calls[1]![1];
    expect(historicalSimReq.now).toBe(DATA_SOURCE.fetchedAt);
  });

  it("renders AWS backend status labels when VITE_API_BASE_URL is configured while keeping DEMO_SIMULATED", async () => {
    vi.stubEnv(
      "VITE_API_BASE_URL",
      "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com"
    );

    const store = createTripSessionStore({
      api: makeApi(),
      storage: makeMemoryStorage().adapter,
      initialHydrationStatus: "loading"
    });
    store.setActiveTab("alerts");

    const loadingHtml = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );
    expect(loadingHtml).toContain("Restoring active trip session from AWS backend...");
    expect(loadingHtml).toContain("AWS BACKEND DISCONNECTED");
    expect(loadingHtml).toContain("DEMO_SIMULATED");

    await store.bootstrap();
    const readyHtml = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );
    expect(readyHtml).toContain("No active trips are currently stored on the AWS backend");
    expect(readyHtml).toContain("AWS BACKEND CONNECTED");
    expect(readyHtml).toContain("DEMO_SIMULATED");
  });

  it("transitions off loading for unexpected 500, 502, and 403 startup errors and supports retry", async () => {
    for (const [status, code, message] of [
      [500, "INTERNAL_ERROR", "DynamoDB read failed"],
      [502, "INVALID_RESPONSE", "Backend returned an empty or invalid JSON response."],
      [403, "HTTP_ERROR", "Forbidden"]
    ] as const) {
      let attempt = 0;
      const store = createTripSessionStore({
        api: makeApi({
          checkBackendHealth: vi.fn(async () => {
            attempt += 1;
            if (attempt === 1) {
              throw new BackendApiError(status, code, message);
            }
            return {
              status: "ok" as const,
              service: "fog-mode-backend" as const,
              dataMode: "DEMO_SIMULATED" as const,
              timestamp: "2026-12-18T08:15:00Z"
            };
          })
        }),
        storage: makeMemoryStorage().adapter
      });

      await store.bootstrap();
      const failedSnap = store.getSnapshot();
      expect(failedSnap.hydrationStatus).toBe("error");
      expect(failedSnap.lastError?.statusCode).toBe(status);
      expect(failedSnap.lastError?.code).toBe(code);

      const errorHtml = renderToStaticMarkup(
        <ConnectionPreview
          heroStage="ready"
          session={toController(store)}
          onOpenSpecimen={() => {}}
          onOpenMethodology={() => {}}
        />
      );
      expect(errorHtml).toContain(`Backend request failed (${status} ${code})`);
      expect(errorHtml).toContain("Retry");

      await store.retryLastAction();
      expect(store.getSnapshot().hydrationStatus).toBe("empty");
      expect(store.getSnapshot().lastError).toBeNull();
    }
  });

  it("preserves existing active trip and alert history when a temporary 500/502 error occurs", async () => {
    const storage = makeMemoryStorage({
      [ACTIVE_TRIP_STORAGE_KEY]: "trip-keep-1"
    });
    const trip = makeTrip("trip-keep-1", "AT_RISK", 5);
    const alert = makeAlert("alert-keep-1", "SAFE", "AT_RISK", "trip-keep-1");

    const store = createTripSessionStore({
      api: makeApi({
        listBackendTrips: vi.fn(async () => ({ trips: [trip], dataSource: DATA_SOURCE })),
        getBackendTrip: vi.fn(async () => ({ trip, alerts: [alert], dataSource: DATA_SOURCE })),
        simulateBackendTrip: vi.fn(async () => {
          throw new BackendApiError(502, "BAD_GATEWAY", "Upstream Lambda timeout");
        })
      }),
      storage: storage.adapter
    });

    await store.bootstrap();
    await store.runSimulation(15, 3);

    const snap = store.getSnapshot();
    expect(snap.hydrationStatus).toBe("ready");
    expect(snap.activeTrip?.tripId).toBe("trip-keep-1");
    expect(snap.alerts.map((a) => a.alertId)).toEqual(["alert-keep-1"]);
    expect(snap.lastError?.statusCode).toBe(502);

    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );
    expect(html).toContain("Backend request failed (502 BAD_GATEWAY)");
    expect(html).toContain("Preserving the last known evaluation for trip trip-kee");
  });

  it("scopes monitor deduplication strictly to the active trip instead of global duplicates", async () => {
    const trip = makeTrip("trip-scope-1", "SAFE", 0);
    const transitionedTrip = makeTrip("trip-scope-1", "AT_RISK", 6);
    const freshAlert = makeAlert("alert-scope-2", "SAFE", "AT_RISK", "trip-scope-1");

    const getBackendTrip = vi
      .fn()
      .mockResolvedValueOnce({ trip, alerts: [], dataSource: DATA_SOURCE })
      .mockResolvedValueOnce({ trip: transitionedTrip, alerts: [freshAlert], dataSource: DATA_SOURCE })
      .mockResolvedValueOnce({ trip: transitionedTrip, alerts: [freshAlert], dataSource: DATA_SOURCE });

    const runBackendMonitor = vi
      .fn()
      // Global duplicatesSuppressed=2 from OTHER trips while THIS trip emitted a fresh alert
      .mockResolvedValueOnce({
        evaluatedCount: 3,
        transitionsDetected: 1,
        alertsRecorded: 1,
        duplicatesSuppressed: 2,
        evaluatedAt: "2026-12-18T08:16:00Z",
        dataSource: DATA_SOURCE
      })
      // Second sweep produces no new alert on THIS active trip
      .mockResolvedValueOnce({
        evaluatedCount: 3,
        transitionsDetected: 0,
        alertsRecorded: 0,
        duplicatesSuppressed: 3,
        evaluatedAt: "2026-12-18T08:21:00Z",
        dataSource: DATA_SOURCE
      });

    const store = createTripSessionStore({
      api: makeApi({
        listBackendTrips: vi.fn(async () => ({ trips: [trip], dataSource: DATA_SOURCE })),
        getBackendTrip,
        runBackendMonitor
      }),
      storage: makeMemoryStorage({ [ACTIVE_TRIP_STORAGE_KEY]: "trip-scope-1" }).adapter
    });

    await store.bootstrap();

    // First sweep: THIS active trip received freshAlert -> lastDeduplicated must be false despite global duplicatesSuppressed=2
    await store.runMonitor();
    expect(store.getSnapshot().newAlertIds.has("alert-scope-2")).toBe(true);
    expect(store.getSnapshot().lastDeduplicated).toBe(false);
    expect(store.getSnapshot().lastMonitorResult?.duplicatesSuppressed).toBe(2);

    // Second sweep: THIS active trip remained active with zero new alerts -> lastDeduplicated is true
    await store.runMonitor();
    expect(store.getSnapshot().newAlertIds.size).toBe(0);
    expect(store.getSnapshot().lastDeduplicated).toBe(true);

    // Without an active trip, global duplicatesSuppressed never triggers active-trip deduplication badge
    const emptyStore = createTripSessionStore({
      api: makeApi({
        runBackendMonitor: vi.fn(async () => ({
          evaluatedCount: 2,
          transitionsDetected: 0,
          alertsRecorded: 0,
          duplicatesSuppressed: 2,
          evaluatedAt: "2026-12-18T08:25:00Z",
          dataSource: DATA_SOURCE
        }))
      }),
      storage: makeMemoryStorage().adapter
    });
    await emptyStore.bootstrap();
    await emptyStore.runMonitor();
    expect(emptyStore.getSnapshot().lastDeduplicated).toBe(false);
    expect(emptyStore.getSnapshot().lastMonitorResult?.duplicatesSuppressed).toBe(2);
  });

  it("displays an explicit archived/expired notice when activeTrip.active is false", async () => {
    const archivedTrip: TripRecord = {
      ...makeTrip("trip-arch-1", "MISSED", 20),
      active: false
    };

    const store = createTripSessionStore({
      api: makeApi({
        getBackendTrip: vi.fn(async () => ({
          trip: archivedTrip,
          alerts: [],
          dataSource: DATA_SOURCE
        }))
      }),
      storage: makeMemoryStorage({ [ACTIVE_TRIP_STORAGE_KEY]: "trip-arch-1" }).adapter
    });

    await store.bootstrap();
    const html = renderToStaticMarkup(
      <ConnectionPreview
        heroStage="ready"
        session={toController(store)}
        onOpenSpecimen={() => {}}
        onOpenMethodology={() => {}}
      />
    );

    expect(html).toContain("ARCHIVED JOURNEY");
    expect(html).toContain("ARCHIVED EXPIRED JOURNEY (NO LONGER MONITORED)");
    expect(html).toContain("ARCHIVED · EXPIRED");
    expect(html).toContain("Historical journey no longer actively monitored");
    expect(html).toContain("Start Current-Time Demo Trip");
  });
});

describe("useTripSession hook compatibility check", () => {
  it("exposes hook signature accepting store", () => {
    expect(typeof useTripSession).toBe("function");
  });
});
