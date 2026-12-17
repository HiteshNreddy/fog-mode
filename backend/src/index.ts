import type { HealthResponse } from "@fog-mode/shared";

export function createHealthStatus(now: Date = new Date()): HealthResponse {
  return {
    status: "ok",
    service: "fog-mode-backend",
    dataMode: "DEMO_SIMULATED",
    timestamp: now.toISOString()
  };
}
