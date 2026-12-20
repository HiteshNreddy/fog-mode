import { useSyncExternalStore } from "react";
import type {
  AlertEventRecord,
  CreateTripRequest,
  HealthResponse,
  JourneyInput,
  MonitorRunResult,
  RiskState,
  ScenarioPreset,
  ScenariosResponse,
  SimulateTripRequest,
  SimulateTripResponse,
  TripRecord,
  TripResponse,
  TripsListResponse
} from "@fog-mode/shared";
import type { ButtonFeedback } from "../components/Button";
import {
  BackendApiError,
  checkBackendHealth,
  createBackendTrip,
  fetchScenarios,
  getApiConfiguration,
  getBackendTrip,
  listBackendTrips,
  runBackendMonitor,
  simulateBackendTrip
} from "../lib/fogModeApi";
import { getLocale, translate } from "../i18n";
import { createRelativeDemoJourney, isHistoricalJourney } from "../lib/journeyForm";

export const ACTIVE_TRIP_STORAGE_KEY = "fog-mode.activeTripId";
const DEFAULT_SIM_NOW = "2026-12-17T06:25:00+05:30";
const DEFAULT_SIM_LAST_UPDATE = "2026-12-17T06:01:00+05:30";
const DEFAULT_SIM_DELAY_MIN = 3;
const DEFAULT_TELEMETRY_AGE_MIN = 24;

export type SessionHydrationStatus = "loading" | "ready" | "empty" | "offline" | "error";
export type LowerSectionTab = "transfer" | "alerts";

export interface StaleRecoveryNotice {
  readonly expiredTripId: string;
  readonly message: string;
}

export interface SessionErrorState {
  readonly statusCode: number;
  readonly code: string;
  readonly message: string;
  readonly actionLabel: string;
}

export interface TripSessionApi {
  readonly checkBackendHealth: (timeoutMs?: number) => Promise<HealthResponse>;
  readonly fetchScenarios: (timeoutMs?: number) => Promise<ScenariosResponse>;
  readonly listBackendTrips: (timeoutMs?: number) => Promise<TripsListResponse>;
  readonly getBackendTrip: (tripId: string) => Promise<TripResponse>;
  readonly createBackendTrip: (payload: CreateTripRequest) => Promise<TripResponse>;
  readonly simulateBackendTrip: (
    tripId: string,
    payload: SimulateTripRequest
  ) => Promise<SimulateTripResponse>;
  readonly runBackendMonitor: (timeoutMs?: number) => Promise<MonitorRunResult>;
}

export interface TripStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TripSessionState {
  readonly hydrationStatus: SessionHydrationStatus;
  readonly backendOnline: boolean;
  readonly offlineMode: boolean;
  readonly activeTripId: string | null;
  readonly activeTrip: TripRecord | null;
  readonly trips: readonly TripRecord[];
  readonly scenarios: readonly ScenarioPreset[];
  readonly alerts: readonly AlertEventRecord[];
  readonly newAlertIds: ReadonlySet<string>;
  readonly lastDeduplicated: boolean;
  readonly recoveryNotice: boolean;
  readonly staleRecoveryNotice: StaleRecoveryNotice | null;
  readonly lastError: SessionErrorState | null;
  readonly simBusy: boolean;
  readonly simFeedback: ButtonFeedback;
  readonly simError: string | null;
  readonly monitorBusy: boolean;
  readonly monitorFeedback: ButtonFeedback;
  readonly monitorError: string | null;
  readonly lastMonitorResult: MonitorRunResult | null;
  readonly creatingTrip: boolean;
  readonly createError: string | null;
  readonly activeTab: LowerSectionTab;
  readonly selectedPresetId: string;
  readonly delayInput: string;
  readonly feedAgeInput: string;
}

export interface TripSessionStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): TripSessionState;
  bootstrap(): Promise<void>;
  retryLastAction(): Promise<void>;
  selectTrip(tripId: string): Promise<void>;
  createTrackedTrip(input: JourneyInput | CreateTripRequest): Promise<TripRecord | null>;
  createDemoTrip(): Promise<TripRecord | null>;
  runSimulation(overrideDelay?: number, overrideAge?: number): Promise<void>;
  runMonitor(): Promise<void>;
  dismissStaleNotice(): void;
  dismissError(): void;
  clearCreateError(): void;
  setActiveTab(tab: LowerSectionTab): void;
  setSelectedPresetId(id: string): void;
  setDelayInput(value: string): void;
  setFeedAgeInput(value: string): void;
}

export interface TripSessionController extends TripSessionState {
  readonly bootstrap: () => Promise<void>;
  readonly retryLastAction: () => Promise<void>;
  readonly selectTrip: (tripId: string) => Promise<void>;
  readonly createTrackedTrip: (
    input: JourneyInput | CreateTripRequest
  ) => Promise<TripRecord | null>;
  readonly createDemoTrip: () => Promise<TripRecord | null>;
  readonly runSimulation: (overrideDelay?: number, overrideAge?: number) => Promise<void>;
  readonly runMonitor: () => Promise<void>;
  readonly dismissStaleNotice: () => void;
  readonly dismissError: () => void;
  readonly clearCreateError: () => void;
  readonly setActiveTab: (tab: LowerSectionTab) => void;
  readonly setSelectedPresetId: (id: string) => void;
  readonly setDelayInput: (value: string) => void;
  readonly setFeedAgeInput: (value: string) => void;
}

const DEFAULT_API: TripSessionApi = {
  checkBackendHealth,
  fetchScenarios,
  listBackendTrips,
  getBackendTrip,
  createBackendTrip,
  simulateBackendTrip,
  runBackendMonitor
};

function createBrowserSessionStorage(): TripStorageAdapter {
  return {
    getItem(key: string): string | null {
      if (typeof window === "undefined") {
        return null;
      }
      try {
        return window.sessionStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      if (typeof window === "undefined") {
        return;
      }
      try {
        window.sessionStorage.setItem(key, value);
      } catch {
        // Ignore storage quota or restricted-mode failures cleanly
      }
    },
    removeItem(key: string): void {
      if (typeof window === "undefined") {
        return;
      }
      try {
        window.sessionStorage.removeItem(key);
      } catch {
        // Ignore storage errors cleanly
      }
    }
  };
}

function classifyBackendError(
  error: unknown,
  fallbackAction = translate(getLocale(), "errors.retryDefaultAction")
): SessionErrorState {
  const locale = getLocale();
  if (error instanceof BackendApiError) {
    if (error.statusCode === 503 || error.code === "BACKEND_UNREACHABLE") {
      return {
        statusCode: 503,
        code: error.code,
        message: error.message,
        actionLabel: translate(locale, "errors.reconnectBackendAction")
      };
    }
    if (error.statusCode === 504 || error.code === "TIMEOUT") {
      return {
        statusCode: 504,
        code: error.code,
        message: error.message,
        actionLabel: translate(locale, "errors.retryRequestAction")
      };
    }
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
      actionLabel: fallbackAction
    };
  }
  return {
    statusCode: 500,
    code: "UNKNOWN_ERROR",
    message: error instanceof Error ? error.message : translate(locale, "errors.unexpectedSession"),
    actionLabel: fallbackAction
  };
}

function isCreateTripRequest(
  input: JourneyInput | CreateTripRequest
): input is CreateTripRequest {
  return "journey" in input;
}

function orderAlertsNewestFirst(alerts: readonly AlertEventRecord[]): readonly AlertEventRecord[] {
  return [...alerts].reverse();
}

export function createTripSessionStore(options?: {
  readonly api?: TripSessionApi;
  readonly storage?: TripStorageAdapter;
  readonly initialHydrationStatus?: SessionHydrationStatus;
}): TripSessionStore {
  const api = options?.api ?? DEFAULT_API;
  const storage = options?.storage ?? createBrowserSessionStorage();
  const initialStatus: SessionHydrationStatus =
    options?.initialHydrationStatus ??
    (typeof window === "undefined" ? "empty" : "loading");

  let state: TripSessionState = {
    hydrationStatus: initialStatus,
    backendOnline: false,
    offlineMode: false,
    activeTripId: storage.getItem(ACTIVE_TRIP_STORAGE_KEY),
    activeTrip: null,
    trips: [],
    scenarios: [],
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
    delayInput: String(DEFAULT_SIM_DELAY_MIN),
    feedAgeInput: String(DEFAULT_TELEMETRY_AGE_MIN)
  };

  const listeners = new Set<() => void>();
  const seenAlertIds = new Set<string>();
  let retryAction: () => Promise<void> = async () => bootstrap();

  const emit = (patch: Partial<TripSessionState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  const applyRestoredTrip = (
    response: TripResponse,
    markExistingAsSeen: boolean
  ): { alerts: readonly AlertEventRecord[]; freshIds: ReadonlySet<string> } => {
    const ordered = orderAlertsNewestFirst(response.alerts);
    const freshIds = new Set<string>();
    for (const alert of ordered) {
      if (markExistingAsSeen) {
        seenAlertIds.add(alert.alertId);
      } else if (!seenAlertIds.has(alert.alertId)) {
        seenAlertIds.add(alert.alertId);
        freshIds.add(alert.alertId);
      }
    }
    return { alerts: ordered, freshIds };
  };

  const handleStaleTrip404 = (
    missingTripId: string,
    trips: readonly TripRecord[] = state.trips
  ) => {
    storage.removeItem(ACTIVE_TRIP_STORAGE_KEY);
    seenAlertIds.clear();
    const locale = getLocale();
    const targetLabel = getApiConfiguration().isRemote
      ? translate(locale, "modal.targetAws")
      : translate(locale, "modal.targetLocal");
    emit({
      activeTripId: null,
      activeTrip: null,
      alerts: [],
      newAlertIds: new Set(),
      lastDeduplicated: false,
      recoveryNotice: false,
      hydrationStatus: trips.length === 0 ? "empty" : "ready",
      staleRecoveryNotice: {
        expiredTripId: missingTripId,
        message: translate(locale, "errors.stale404ClearedDetail", { tripId: missingTripId })
      },
      lastError: {
        statusCode: 404,
        code: "TRIP_NOT_FOUND",
        message: translate(locale, "errors.stale404TargetDetail", {
          tripId: missingTripId,
          target: targetLabel
        }),
        actionLabel: translate(locale, "errors.startNewSessionAction")
      }
    });
  };

  const handleRequestError = (error: unknown, retryFn: () => Promise<void>): SessionErrorState => {
    retryAction = retryFn;
    const classified = classifyBackendError(error);
    if (classified.statusCode === 503) {
      emit({
        backendOnline: false,
        offlineMode: true,
        hydrationStatus: state.activeTrip ? "ready" : "offline",
        lastError: classified
      });
    } else if (classified.statusCode === 504) {
      emit({
        hydrationStatus: state.activeTrip ? "ready" : "error",
        lastError: classified
      });
    } else {
      emit({
        hydrationStatus: state.activeTrip ? "ready" : "error",
        lastError: classified
      });
    }
    return classified;
  };

  const bootstrap = async (): Promise<void> => {
    retryAction = bootstrap;
    emit({
      hydrationStatus: "loading",
      lastError: null
    });

    const savedTripId = storage.getItem(ACTIVE_TRIP_STORAGE_KEY);

    try {
      const [_health, scenariosRes, tripsRes] = await Promise.all([
        api.checkBackendHealth(),
        api.fetchScenarios(),
        api.listBackendTrips()
      ]);

      emit({
        backendOnline: true,
        offlineMode: false,
        scenarios: scenariosRes.scenarios,
        trips: tripsRes.trips
      });

      if (!savedTripId) {
        emit({
          activeTripId: null,
          activeTrip: null,
          alerts: [],
          newAlertIds: new Set(),
          hydrationStatus: tripsRes.trips.length === 0 ? "empty" : "ready",
          lastError: null
        });
        return;
      }

      try {
        const tripRes = await api.getBackendTrip(savedTripId);
        const { alerts } = applyRestoredTrip(tripRes, true);
        emit({
          activeTripId: tripRes.trip.tripId,
          activeTrip: tripRes.trip,
          alerts,
          newAlertIds: new Set(),
          staleRecoveryNotice: null,
          lastError: null,
          hydrationStatus: "ready",
          delayInput: String(tripRes.trip.currentDelayMin),
          feedAgeInput: String(tripRes.trip.assessment.margins.dataAgeMin)
        });
      } catch (tripError) {
        if (tripError instanceof BackendApiError && tripError.statusCode === 404) {
          handleStaleTrip404(savedTripId, tripsRes.trips);
          return;
        }
        handleRequestError(tripError, bootstrap);
      }
    } catch (error) {
      handleRequestError(error, bootstrap);
    }
  };

  const selectTrip = async (tripId: string): Promise<void> => {
    retryAction = () => selectTrip(tripId);
    emit({ lastError: null, simError: null, monitorError: null });

    try {
      const tripRes = await api.getBackendTrip(tripId);
      storage.setItem(ACTIVE_TRIP_STORAGE_KEY, tripRes.trip.tripId);
      const { alerts } = applyRestoredTrip(tripRes, true);
      emit({
        backendOnline: true,
        offlineMode: false,
        hydrationStatus: "ready",
        activeTripId: tripRes.trip.tripId,
        activeTrip: tripRes.trip,
        alerts,
        newAlertIds: new Set(),
        staleRecoveryNotice: null,
        lastDeduplicated: false,
        recoveryNotice: false,
        delayInput: String(tripRes.trip.currentDelayMin),
        feedAgeInput: String(tripRes.trip.assessment.margins.dataAgeMin)
      });
    } catch (error) {
      if (error instanceof BackendApiError && error.statusCode === 404) {
        handleStaleTrip404(tripId);
        return;
      }
      handleRequestError(error, () => selectTrip(tripId));
    }
  };

  const createTrackedTrip = async (
    input: JourneyInput | CreateTripRequest
  ): Promise<TripRecord | null> => {
    const requestPayload: CreateTripRequest = isCreateTripRequest(input)
      ? input
      : isHistoricalJourney(input)
        ? {
            journey: input,
            alertEmail: "traveller@fogmode.demo",
            now: DEFAULT_SIM_NOW,
            lastUpdateAt: DEFAULT_SIM_LAST_UPDATE
          }
        : {
            journey: input,
            alertEmail: "traveller@fogmode.demo",
            now: new Date().toISOString(),
            lastUpdateAt: new Date(Date.now() - 2 * 60_000).toISOString()
          };

    retryAction = async () => {
      await createTrackedTrip(requestPayload);
    };
    emit({
      creatingTrip: true,
      createError: null,
      lastError: null,
      simError: null,
      monitorError: null
    });

    try {
      const created = await api.createBackendTrip(requestPayload);

      storage.setItem(ACTIVE_TRIP_STORAGE_KEY, created.trip.tripId);
      seenAlertIds.clear();
      const ordered = orderAlertsNewestFirst(created.alerts);
      ordered.forEach((a) => seenAlertIds.add(a.alertId));

      let updatedTrips: readonly TripRecord[] = [created.trip, ...state.trips.filter((t) => t.tripId !== created.trip.tripId)];
      try {
        const listRes = await api.listBackendTrips();
        updatedTrips = listRes.trips;
      } catch {
        // Keep optimistic trip list entry if background refresh is unnecessary/fails
      }

      emit({
        creatingTrip: false,
        createError: null,
        backendOnline: true,
        offlineMode: false,
        hydrationStatus: "ready",
        activeTripId: created.trip.tripId,
        activeTrip: created.trip,
        trips: updatedTrips,
        alerts: ordered,
        newAlertIds: new Set(),
        lastDeduplicated: false,
        recoveryNotice: false,
        staleRecoveryNotice: null,
        lastError: null,
        delayInput: String(created.trip.currentDelayMin),
        feedAgeInput: String(created.trip.assessment.margins.dataAgeMin)
      });
      return created.trip;
    } catch (error) {
      const classified = handleRequestError(error, async () => {
        await createTrackedTrip(requestPayload);
      });
      emit({ creatingTrip: false, createError: classified.message });
      return null;
    }
  };

  const createDemoTrip = async (): Promise<TripRecord | null> => {
    const seed = createRelativeDemoJourney();
    return createTrackedTrip({
      journey: seed.journey,
      alertEmail: "traveller@fogmode.demo",
      now: seed.now,
      lastUpdateAt: seed.lastUpdateAt
    });
  };

  const runSimulation = async (overrideDelay?: number, overrideAge?: number): Promise<void> => {
    const parsedDelay = overrideDelay ?? Number(state.delayInput);
    const parsedAge = overrideAge ?? Number(state.feedAgeInput);

    if (!Number.isFinite(parsedDelay) || parsedDelay < 0) {
      emit({
        simError: translate(getLocale(), "simulator.delayNonNegative"),
        simFeedback: "error"
      });
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 0) {
      emit({
        simError: translate(getLocale(), "simulator.ageNonNegative"),
        simFeedback: "error"
      });
      return;
    }

    retryAction = () => runSimulation(overrideDelay, overrideAge);
    emit({
      simBusy: true,
      simError: null,
      simFeedback: "idle",
      lastError: null
    });

    try {
      let tripId = state.activeTripId;
      let previousState: RiskState = state.activeTrip?.assessment.state ?? "SAFE";

      if (!tripId) {
        const seed = createRelativeDemoJourney();
        const created = await api.createBackendTrip({
          journey: seed.journey,
          alertEmail: "traveller@fogmode.demo",
          now: seed.now,
          lastUpdateAt: seed.lastUpdateAt
        });
        tripId = created.trip.tripId;
        previousState = created.trip.assessment.state;
        storage.setItem(ACTIVE_TRIP_STORAGE_KEY, tripId);
        seenAlertIds.clear();
        created.alerts.forEach((a) => seenAlertIds.add(a.alertId));
        emit({
          activeTripId: tripId,
          activeTrip: created.trip,
          alerts: orderAlertsNewestFirst(created.alerts),
          staleRecoveryNotice: null
        });
      }

      const currentJourney = state.activeTrip?.journey;
      const simNow =
        currentJourney && !isHistoricalJourney(currentJourney)
          ? new Date().toISOString()
          : (state.activeTrip?.assessment.dataSource.fetchedAt ?? DEFAULT_SIM_NOW);
      const result = await api.simulateBackendTrip(tripId, {
        delayMin: parsedDelay,
        feedAgeMin: parsedAge,
        now: simNow
      });

      let nextAlerts = state.alerts;
      let nextFreshIds = state.newAlertIds;
      if (result.alertEmitted && !seenAlertIds.has(result.alertEmitted.alertId)) {
        seenAlertIds.add(result.alertEmitted.alertId);
        const fresh = new Set<string>();
        fresh.add(result.alertEmitted.alertId);
        nextFreshIds = fresh;
        nextAlerts = [result.alertEmitted, ...state.alerts];
      }

      const recovered = previousState !== "SAFE" && result.trip.assessment.state === "SAFE";
      const updatedTrips = [
        result.trip,
        ...state.trips.filter((t) => t.tripId !== result.trip.tripId)
      ];

      emit({
        backendOnline: true,
        offlineMode: false,
        hydrationStatus: "ready",
        activeTrip: result.trip,
        trips: updatedTrips,
        alerts: nextAlerts,
        newAlertIds: nextFreshIds,
        lastDeduplicated: Boolean(result.deduplicated || result.alertEmitted === null),
        recoveryNotice: recovered,
        simBusy: false,
        simFeedback: "success",
        delayInput: String(parsedDelay),
        feedAgeInput: String(parsedAge),
        lastError: null
      });

      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          if (state.simFeedback === "success") {
            emit({ simFeedback: "idle" });
          }
        }, 1100);
      }
    } catch (error) {
      if (error instanceof BackendApiError && error.statusCode === 404 && state.activeTripId) {
        emit({ simBusy: false, simFeedback: "error" });
        handleStaleTrip404(state.activeTripId);
        return;
      }
      const classified = handleRequestError(error, () => runSimulation(overrideDelay, overrideAge));
      emit({
        simBusy: false,
        simFeedback: "error",
        simError: classified.message
      });
    }
  };

  const runMonitor = async (): Promise<void> => {
    retryAction = runMonitor;
    emit({
      monitorBusy: true,
      monitorError: null,
      monitorFeedback: "idle",
      lastError: null
    });

    try {
      const monitorResult = await api.runBackendMonitor();
      const tripsRes = await api.listBackendTrips();

      let refreshedTrip = state.activeTrip;
      let refreshedAlerts = state.alerts;
      let freshIds: ReadonlySet<string> = new Set();
      let recoveryNotice = state.recoveryNotice;

      if (state.activeTripId) {
        try {
          const tripRes = await api.getBackendTrip(state.activeTripId);
          const previousState = state.activeTrip?.assessment.state;
          const restored = applyRestoredTrip(tripRes, false);
          refreshedTrip = tripRes.trip;
          refreshedAlerts = restored.alerts;
          freshIds = restored.freshIds;
          if (previousState && previousState !== "SAFE" && tripRes.trip.assessment.state === "SAFE") {
            recoveryNotice = true;
          }
        } catch (refreshError) {
          if (refreshError instanceof BackendApiError && refreshError.statusCode === 404) {
            emit({
              monitorBusy: false,
              monitorFeedback: "idle",
              lastMonitorResult: monitorResult,
              trips: tripsRes.trips
            });
            handleStaleTrip404(state.activeTripId, tripsRes.trips);
            return;
          }
          throw refreshError;
        }
      }

      const activeTripDeduplicated =
        state.activeTripId !== null &&
        refreshedTrip !== null &&
        refreshedTrip.active &&
        freshIds.size === 0 &&
        monitorResult.evaluatedCount > 0;

      emit({
        backendOnline: true,
        offlineMode: false,
        hydrationStatus:
          refreshedTrip !== null ? "ready" : tripsRes.trips.length === 0 ? "empty" : "ready",
        trips: tripsRes.trips,
        activeTrip: refreshedTrip,
        alerts: refreshedAlerts,
        newAlertIds: freshIds,
        lastDeduplicated: activeTripDeduplicated,
        recoveryNotice,
        lastMonitorResult: monitorResult,
        monitorBusy: false,
        monitorFeedback: "success",
        lastError: null,
        ...(refreshedTrip
          ? {
              delayInput: String(refreshedTrip.currentDelayMin),
              feedAgeInput: String(refreshedTrip.assessment.margins.dataAgeMin)
            }
          : {})
      });

      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          if (state.monitorFeedback === "success") {
            emit({ monitorFeedback: "idle" });
          }
        }, 1100);
      }
    } catch (error) {
      const classified = handleRequestError(error, runMonitor);
      emit({
        monitorBusy: false,
        monitorFeedback: "error",
        monitorError: classified.message
      });
    }
  };

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot(): TripSessionState {
      return state;
    },
    bootstrap,
    retryLastAction: async () => retryAction(),
    selectTrip,
    createTrackedTrip,
    createDemoTrip,
    runSimulation,
    runMonitor,
    dismissStaleNotice: () => emit({ staleRecoveryNotice: null, lastError: null }),
    dismissError: () => emit({ lastError: null }),
    clearCreateError: () => emit({ createError: null }),
    setActiveTab: (tab) => emit({ activeTab: tab }),
    setSelectedPresetId: (id) => emit({ selectedPresetId: id }),
    setDelayInput: (value) => emit({ delayInput: value }),
    setFeedAgeInput: (value) => emit({ feedAgeInput: value })
  };
}

export function useTripSession(store: TripSessionStore): TripSessionController {
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot
  );

  return {
    ...snapshot,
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
