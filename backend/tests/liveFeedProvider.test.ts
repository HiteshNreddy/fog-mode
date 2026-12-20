import { describe, expect, it, vi } from "vitest";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { createRuntimeContainer } from "../src/handlers/container.js";
import { LiveFeedProvider } from "../src/providers/liveFeedProvider.js";

describe("LiveFeedProvider adapter seam", () => {
  it("maps injected fetchDelay observations into LIVE FeedReadings with accurate stale age", async () => {
    const fetchDelay = vi.fn(async (serviceId: string) => {
      if (serviceId === "FM-101") {
        return { delayMin: 9, observedAt: "2026-12-17T08:00:00Z" };
      }
      return { delayMin: 2, observedAt: "2026-12-17T08:19:00Z" };
    });

    const provider = new LiveFeedProvider({
      fetchDelay,
      label: "Unit Test Live Adapter"
    });

    const staleReading = await provider.getFeedReading({
      leg1ServiceId: "FM-101",
      leg2ServiceId: "FM-204",
      now: "2026-12-17T08:20:00Z"
    });
    expect(fetchDelay).toHaveBeenCalledWith("FM-101");
    expect(staleReading.leg1DelayMin).toBe(9);
    expect(staleReading.leg2DelayMin).toBe(0);
    expect(staleReading.dataSource).toEqual({
      mode: "LIVE",
      label: "Unit Test Live Adapter",
      lastUpdateAt: "2026-12-17T08:00:00.000Z",
      fetchedAt: "2026-12-17T08:20:00.000Z",
      dataAgeMin: 20,
      isStale: true
    });

    const freshReading = await provider.getFeedReading({
      leg1ServiceId: "FM-102",
      leg2ServiceId: "FM-204",
      now: "2026-12-17T08:20:00Z"
    });
    expect(freshReading.dataSource.mode).toBe("LIVE");
    expect(freshReading.dataSource.dataAgeMin).toBe(1);
    expect(freshReading.dataSource.isStale).toBe(false);
  });

  it("fails closed when FEED_BACKEND=live is set without liveFeedFetchDelay and wires LiveFeedProvider when provided", () => {
    expect(() =>
      createRuntimeContainer({
        env: { FEED_BACKEND: "live" }
      })
    ).toThrow(/liveFeedFetchDelay/);

    const container = createRuntimeContainer({
      env: { FEED_BACKEND: "live" },
      liveFeedFetchDelay: async () => ({
        delayMin: 4,
        observedAt: "2026-12-17T08:19:00Z"
      })
    });
    expect(container.feedProvider).toBeInstanceOf(LiveFeedProvider);
  });

  it("tags emitted transition alerts with dataSourceMode LIVE when LiveFeedProvider is active", async () => {
    let delayMin = 2;
    const container = createRuntimeContainer({
      env: { FEED_BACKEND: "live" },
      clock: () => new Date("2026-12-17T08:15:00Z"),
      liveFeedFetchDelay: async () => ({
        delayMin,
        observedAt: "2026-12-17T08:14:00Z"
      })
    });

    const preset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;
    const created = await container.tripService.createTrip({
      journey: preset.journey,
      scenarioId: preset.id,
      now: preset.now,
      lastUpdateAt: preset.lastUpdateAt
    });
    expect(created.trip.assessment.state).toBe("SAFE");

    delayMin = 25;
    const outcome = await container.tripService.evaluateExistingTrip(
      created.trip,
      "2026-12-17T08:16:00Z"
    );
    expect(outcome.trip.assessment.state).toBe("MISSED");
    expect(outcome.alertEmitted?.dataSourceMode).toBe("LIVE");
    expect(outcome.alertEmitted?.summary).toMatch(/^\[LIVE\]/);
  });
});
