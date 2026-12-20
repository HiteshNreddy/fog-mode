import type { HealthResponse } from "@fog-mode/shared";

export {
  evaluateConnectionRisk,
  minutesBetween,
  parseTimezoneAwareTimestamp,
  PLATFORM_BUFFER_MINUTES,
  resolveNowTimestamp,
  resolvePlatformTransfer,
  RiskValidationError,
  STALE_DATA_THRESHOLD_MINUTES
} from "./core/riskEngine.js";
export type { CoreRiskEvaluation, EvaluateConnectionInput } from "./core/riskEngine.js";
export {
  computeDynamicTransferBuffer,
  estimateLegMetrics,
  haversineDistanceKm
} from "./core/distanceModel.js";
export type {
  DynamicTransferBufferInput,
  LegDistanceMetrics,
  LegDistanceOptions
} from "./core/distanceModel.js";
export { findNextFeasibleService } from "./core/nextService.js";
export type { FindNextServiceInput } from "./core/nextService.js";
export { DEMO_SCENARIOS_DATA_MODE, SCENARIO_PRESETS } from "./data/scenarios.js";
export { getStationMetadata, resolveStationCode } from "./data/stationCodes.js";
export type { StationMetadata } from "./data/stationCodes.js";
export { DEMO_TIMETABLE, DEMO_TIMETABLE_LABEL } from "./data/timetable.js";
export type { FeedProvider, FeedQuery, FeedReading } from "./providers/feedProvider.js";
export {
  formatIstDdMmYyyy,
  isFiveDigitTrainNumber,
  normalizeRailKitTimestamp,
  RailKitAdapter
} from "./adapters/railKitAdapter.js";
export type {
  LiveTrainStatusFallback,
  LiveTrainStatusResult,
  LiveTrainStatusSuccess,
  RailKitAdapterOptions,
  RailKitFallbackReason,
  RailKitSdkClient,
  TrainsBetweenCandidate,
  TrainsBetweenResult
} from "./adapters/railKitAdapter.js";
export { RailKitFeedProvider } from "./providers/railKitFeedProvider.js";
export type { RailKitFeedProviderOptions } from "./providers/railKitFeedProvider.js";
export { SimulatedFeedProvider } from "./providers/simulatedFeed.js";
export type { SimulatedFeedReading, TripSimulationOverride } from "./providers/simulatedFeed.js";
export type {
  AlertDispatchPayload,
  NotificationAdapter,
  NotificationDispatchResult
} from "./providers/notificationAdapter.js";
export { LocalNotificationAdapter } from "./providers/localNotificationAdapter.js";
export type { RecordedLocalNotification } from "./providers/localNotificationAdapter.js";
export { SnsNotificationAdapter } from "./providers/snsNotificationAdapter.js";
export type { SnsNotificationAdapterOptions } from "./providers/snsNotificationAdapter.js";
export type { AlertRepository, RecordAlertResult } from "./repositories/alertRepository.js";
export { DynamoDbAlertRepository } from "./repositories/dynamoAlertRepository.js";
export type { DynamoDbAlertRepositoryOptions } from "./repositories/dynamoAlertRepository.js";
export { InMemoryAlertRepository } from "./repositories/inMemoryAlertRepository.js";
export { TripConcurrencyError } from "./repositories/tripRepository.js";
export type { SaveTripOptions, TripRepository } from "./repositories/tripRepository.js";
export { DynamoDbTripRepository } from "./repositories/dynamoTripRepository.js";
export type { DynamoDbTripRepositoryOptions } from "./repositories/dynamoTripRepository.js";
export { InMemoryTripRepository } from "./repositories/inMemoryTripRepository.js";
export {
  AlertEngine,
  buildAlertIdempotencyKey,
  resolveTransitionType
} from "./services/alertEngine.js";
export type { EvaluateTransitionInput, EvaluateTransitionOutput } from "./services/alertEngine.js";
export { TripNotFoundError, TripService } from "./services/tripService.js";
export type {
  TripReevaluationOutcome,
  TripServiceDependencies
} from "./services/tripService.js";
export { MonitorHandler } from "./handlers/monitor.js";
export type { MonitorHandlerDependencies } from "./handlers/monitor.js";
export { createRuntimeContainer } from "./handlers/container.js";
export type { RuntimeContainerOptions } from "./handlers/container.js";
export { createApiGatewayHandler, handler as apiLambdaHandler } from "./handlers/apiLambda.js";
export {
  createScheduledMonitorLambda,
  handler as monitorLambdaHandler
} from "./handlers/monitorLambda.js";
export {
  createBackendContainer,
  createHttpDispatcher,
  createHttpHandler
} from "./handlers/httpRouter.js";
export type {
  BackendContainer,
  DispatchHttpInput,
  DispatchHttpOutput,
  HttpRouterOptions,
  LocalBackendContainer
} from "./handlers/httpRouter.js";
export { startLocalServer } from "./handlers/localServer.js";
export type { LocalServerInstance } from "./handlers/localServer.js";

export function createHealthStatus(
  now: Date = new Date(),
  dataMode: HealthResponse["dataMode"] =
    process.env.FEED_BACKEND?.trim().toLowerCase() === "railkit" &&
    Boolean(process.env.RAILKIT_API_KEY?.trim())
      ? "LIVE_RAILKIT"
      : "DEMO_SIMULATED"
): HealthResponse {
  return {
    status: "ok",
    service: "fog-mode-backend",
    dataMode,
    timestamp: now.toISOString()
  };
}
