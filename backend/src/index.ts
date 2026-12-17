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
export type { SimulatedFeedReading } from "./providers/simulatedFeed.js";

export function createHealthStatus(now: Date = new Date()): HealthResponse {
  return {
    status: "ok",
    service: "fog-mode-backend",
    dataMode: "DEMO_SIMULATED",
    timestamp: now.toISOString()
  };
}
