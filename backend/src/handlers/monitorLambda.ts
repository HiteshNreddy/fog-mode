import type { ScheduledEvent } from "aws-lambda";
import type { MonitorRunResult } from "@fog-mode/shared";
import { createRuntimeContainer } from "./container.js";
import type { MonitorHandler } from "./monitor.js";

let cachedMonitor: MonitorHandler | undefined;

function getMonitorHandler(): MonitorHandler {
  if (!cachedMonitor) {
    cachedMonitor = createRuntimeContainer().monitorHandler;
  }
  return cachedMonitor;
}

export function createScheduledMonitorLambda(customMonitor?: MonitorHandler) {
  return async (_event: ScheduledEvent): Promise<MonitorRunResult> => {
    const monitor = customMonitor ?? getMonitorHandler();
    const result = await monitor.run();

    console.info(
      JSON.stringify({
        event: "fog_mode_monitor_completed",
        evaluatedCount: result.evaluatedCount,
        transitionsDetected: result.transitionsDetected,
        alertsRecorded: result.alertsRecorded,
        duplicatesSuppressed: result.duplicatesSuppressed,
        evaluatedAt: result.evaluatedAt,
        dataMode: result.dataSource.mode
      })
    );

    return result;
  };
}

export const handler = createScheduledMonitorLambda();
