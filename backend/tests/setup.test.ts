import { describe, expect, it } from "vitest";
import { DATA_MODES, RISK_STATES } from "@fog-mode/shared";
import { createHealthStatus } from "../src/index.js";

describe("backend workspace foundation", () => {
  it("exposes expected shared domain constants", () => {
    expect(RISK_STATES).toEqual(["SAFE", "AT_RISK", "MISSED"]);
    expect(DATA_MODES).toEqual(["DEMO_SIMULATED", "LIVE", "LIVE_RAILKIT"]);
  });

  it("reports DEMO_SIMULATED mode in health status", () => {
    const fixedDate = new Date("2026-12-17T14:00:00.000Z");
    expect(createHealthStatus(fixedDate)).toEqual({
      status: "ok",
      service: "fog-mode-backend",
      dataMode: "DEMO_SIMULATED",
      timestamp: "2026-12-17T14:00:00.000Z"
    });
  });
});
