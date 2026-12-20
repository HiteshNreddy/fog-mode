export const RISK_STATES = ["SAFE", "AT_RISK", "MISSED"] as const;
export type RiskState = (typeof RISK_STATES)[number];

export const DATA_MODES = ["DEMO_SIMULATED", "LIVE", "LIVE_RAILKIT"] as const;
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
  readonly dataMode: DataMode;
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

export type AlertTransitionType =
  | "ESCALATION_TO_AT_RISK"
  | "ESCALATION_TO_MISSED"
  | "RECOVERY_TO_SAFE"
  | "RECOVERY_TO_AT_RISK";

export type NotificationStatus =
  | "RECORDED_LOCAL"
  | "SUPPRESSED_DUPLICATE"
  | "PUBLISHED_SNS"
  | "FAILED_SNS";

export interface AlertEventRecord {
  readonly alertId: string;
  readonly tripId: string;
  readonly idempotencyKey: string;
  readonly previousState: RiskState;
  readonly currentState: RiskState;
  readonly transitionType: AlertTransitionType;
  readonly summary: string;
  readonly notificationStatus: NotificationStatus;
  readonly notificationDetail: string;
  readonly dataSourceMode: DataMode;
  readonly dispatched?: boolean;
  readonly createdAt: string;
}

export interface TripSimulationState {
  readonly delayMin: number;
  readonly lastUpdateAt: string;
  readonly leg2DelayMin?: number;
  readonly recordedAt?: string;
}

export interface TripRecord {
  readonly tripId: string;
  readonly journey: JourneyInput;
  readonly scenarioId?: string;
  readonly alertEmail?: string;
  readonly currentDelayMin: number;
  readonly active: boolean;
  readonly stateEpoch: number;
  readonly simulation?: TripSimulationState;
  readonly assessment: EvaluateJourneyResponse;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateTripRequest {
  readonly journey: JourneyInput;
  readonly scenarioId?: string;
  readonly alertEmail?: string;
  readonly now?: string;
  readonly lastUpdateAt?: string;
}

export interface SimulateTripRequest {
  readonly delayMin: number;
  readonly feedAgeMin?: number;
  readonly lastUpdateAt?: string;
  readonly now?: string;
}

export interface TripResponse {
  readonly trip: TripRecord;
  readonly alerts: readonly AlertEventRecord[];
  readonly dataSource: DataSourceMetadata;
}

export interface TripsListResponse {
  readonly trips: readonly TripRecord[];
  readonly dataSource: DataSourceMetadata;
}

export interface SimulateTripResponse {
  readonly trip: TripRecord;
  readonly alertEmitted: AlertEventRecord | null;
  readonly deduplicated: boolean;
  readonly dataSource: DataSourceMetadata;
}

export interface MonitorRunResult {
  readonly evaluatedCount: number;
  readonly transitionsDetected: number;
  readonly alertsRecorded: number;
  readonly duplicatesSuppressed: number;
  readonly evaluatedAt: string;
  readonly dataSource: DataSourceMetadata;
}

export interface ApiErrorResponse {
  readonly error: {
    readonly code: string;
    readonly message: string;
  };
}
