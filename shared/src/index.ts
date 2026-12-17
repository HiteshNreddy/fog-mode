export const RISK_STATES = ["SAFE", "AT_RISK", "MISSED"] as const;
export type RiskState = (typeof RISK_STATES)[number];

export const DATA_MODES = ["DEMO_SIMULATED", "LIVE"] as const;
export type DataMode = (typeof DATA_MODES)[number];

export interface DataSourceMetadata {
  readonly mode: DataMode;
  readonly label: string;
  readonly fetchedAt: string;
  readonly feedAgeSeconds: number;
  readonly isStale: boolean;
}

export interface SimulatedDataSourceMetadata extends DataSourceMetadata {
  readonly mode: "DEMO_SIMULATED";
}

export interface TrainLegInput {
  readonly serviceId: string;
  readonly lineName: string;
  readonly origin: string;
  readonly destination: string;
  /** ISO-8601 timestamp for Leg 1 arrival or Leg 2 departure */
  readonly scheduledTime: string;
  readonly estimatedDelayMinutes: number;
  readonly platform?: string;
}

export interface JourneyInput {
  readonly leg1: TrainLegInput;
  readonly leg2: TrainLegInput;
  readonly minTransferMinutes: number;
  readonly safetyBufferMinutes?: number;
}

export interface RiskMarginBreakdown {
  readonly scheduledMinutes: number;
  readonly nominalMinutes: number;
  readonly pessimisticMinutes: number;
  readonly uncertaintyMinutes: number;
  readonly minTransferMinutes: number;
  readonly safetyBufferMinutes: number;
}

export type RiskReasonCode =
  | "TRANSFER_MARGIN"
  | "LEG1_DELAY"
  | "LEG2_DELAY"
  | "STALE_TELEMETRY"
  | "MISSED_WINDOW";

export interface RiskReason {
  readonly code: RiskReasonCode;
  readonly title: string;
  readonly detail: string;
}

export interface TimetableService {
  readonly serviceId: string;
  readonly lineName: string;
  readonly origin: string;
  readonly destination: string;
  readonly scheduledDeparture: string;
  readonly scheduledArrival: string;
  readonly platform?: string;
}

export interface NextServiceRecommendation {
  readonly service: TimetableService;
  readonly transferMarginMinutes: number;
  readonly isTentativeDueToStaleData: boolean;
  readonly reason: string;
}

export interface EvaluateJourneyRequest {
  readonly journey: JourneyInput;
  readonly scenarioId?: string;
  readonly simulatedFeedAgeSeconds?: number;
}

export interface EvaluateJourneyResponse {
  readonly state: RiskState;
  readonly summary: string;
  readonly margins: RiskMarginBreakdown;
  readonly reasons: readonly RiskReason[];
  readonly nextFeasibleService: NextServiceRecommendation | null;
  readonly dataSource: DataSourceMetadata;
}

export interface ScenarioPreset {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly expectedStateHint: RiskState;
  readonly feedAgeSeconds: number;
  readonly journey: JourneyInput;
}

export interface ScenariosResponse {
  readonly scenarios: readonly ScenarioPreset[];
  readonly dataSource: SimulatedDataSourceMetadata;
}

export interface HealthResponse {
  readonly status: "ok";
  readonly service: "fog-mode-backend";
  readonly dataMode: DataMode;
  readonly timestamp: string;
}

export interface SubscribeAlertRequest {
  readonly email: string;
  readonly journey: JourneyInput;
  readonly simulatedFeedAgeSeconds?: number;
}

export interface AlertTransitionRecord {
  readonly watchId: string;
  readonly dedupeKey: string;
  readonly previousState: RiskState | null;
  readonly currentState: RiskState;
  readonly alertDispatched: boolean;
  readonly deduplicated: boolean;
}

export interface SubscribeAlertResponse {
  readonly watchId: string;
  readonly email: string;
  readonly dedupeKey: string;
  readonly initialState: RiskState;
  readonly alertDispatched: boolean;
  readonly deduplicated: boolean;
  readonly message: string;
  readonly dataSource: DataSourceMetadata;
}

export interface ApiErrorResponse {
  readonly error: {
    readonly code: string;
    readonly message: string;
  };
}
