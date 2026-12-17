export const RISK_STATES = ["SAFE", "AT_RISK", "MISSED"] as const;
export type RiskState = (typeof RISK_STATES)[number];

export const DATA_MODES = ["DEMO_SIMULATED", "LIVE"] as const;
export type DataMode = (typeof DATA_MODES)[number];

export const PLATFORM_RELATIONS = ["same", "different", "unknown"] as const;
export type PlatformRelation = (typeof PLATFORM_RELATIONS)[number];

export interface DataSourceMetadata {
  readonly mode: DataMode;
  readonly label: string;
  readonly lastUpdateAt: string;
  readonly fetchedAt: string;
  readonly dataAgeMin: number;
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
  /** Timezone-aware ISO-8601 timestamp (arrival for Leg 1, departure for Leg 2) */
  readonly scheduledTime: string;
  readonly estimatedDelayMin: number;
  readonly platform?: string;
}

export interface JourneyInput {
  readonly leg1: TrainLegInput;
  readonly leg2: TrainLegInput;
  readonly userBufferMin: number;
}

export interface RiskMarginBreakdown {
  readonly platformRelation: PlatformRelation;
  readonly platformBufferMin: number;
  readonly userBufferMin: number;
  readonly transferNeededMin: number;
  readonly predictedArrival1: string;
  readonly dataAgeMin: number;
  readonly uncertaintyMin: number;
  readonly slackMin: number;
  readonly bestCaseSlackMin: number;
  readonly worstCaseSlackMin: number;
}

export type RiskReasonCode =
  | "TRANSFER_REQUIREMENT"
  | "LEG1_DELAY"
  | "DATA_UNCERTAINTY"
  | "CONNECTION_SLACK"
  | "MISSED_CONNECTION";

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
  readonly dataMode: "DEMO_SIMULATED";
}

export interface NextServiceRecommendation {
  readonly service: TimetableService;
  readonly slackMin: number;
  readonly transferNeededMin: number;
  readonly isTentativeDueToStaleData: boolean;
  readonly reason: string;
}

export interface EvaluateJourneyRequest {
  readonly journey: JourneyInput;
  readonly scenarioId?: string;
  readonly lastUpdateAt?: string;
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
  readonly expectedState: RiskState;
  readonly now: string;
  readonly lastUpdateAt: string;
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
  readonly scenarioId?: string;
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
