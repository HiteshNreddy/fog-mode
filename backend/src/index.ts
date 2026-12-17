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
export { findNextFeasibleService } from "./core/nextService.js";
export type { FindNextServiceInput } from "./core/nextService.js";
export { DEMO_SCENARIOS_DATA_MODE, SCENARIO_PRESETS } from "./data/scenarios.js";
export { DEMO_TIMETABLE, DEMO_TIMETABLE_LABEL } from "./data/timetable.js";
export type { FeedProvider, FeedQuery, FeedReading } from "./providers/feedProvider.js";
export { SimulatedFeedProvider } from "./providers/simulatedFeed.js";
export type { SimulatedFeedReading, TripSimulationOverride } from "./providers/simulatedFeed.js";
export type {
  AlertDispatchPayload,
  NotificationAdapter,
  NotificationDispatchResult
} from "./providers/notificationAdapter.js";
export { LocalNotificationAdapter } from "./providers/localNotificationAdapter.js";
export type { RecordedLocalNotification } from "./providers/localNotificationAdapter.js";
export type { AlertRepository, RecordAlertResult } from "./repositories/alertRepository.js";
export { InMemoryAlertRepository } from "./repositories/inMemoryAlertRepository.js";
export type { TripRepository } from "./repositories/tripRepository.js";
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
export { createBackendContainer, createHttpHandler } from "./handlers/httpRouter.js";
export type { BackendContainer, HttpRouterOptions } from "./handlers/httpRouter.js";
export { startLocalServer } from "./handlers/localServer.js";
export type { LocalServerInstance } from "./handlers/localServer.js";

export function createHealthStatus(now: Date = new Date()): HealthResponse {
  return {
    status: "ok",
    service: "fog-mode-backend",
    dataMode: "DEMO_SIMULATED",
    timestamp: now.toISOString()
  };
}
