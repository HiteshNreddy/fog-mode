import { describe, expect, it } from "vitest";
import { DATA_MODES, RISK_STATES } from "@fog-mode/shared";

describe("frontend workspace foundation", () => {
  it("resolves shared API contract constants", () => {
    expect(DATA_MODES).toContain("DEMO_SIMULATED");
    expect(RISK_STATES).toEqual(["SAFE", "AT_RISK", "MISSED"]);
  });
});
