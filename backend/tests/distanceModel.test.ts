import { describe, expect, it } from "vitest";
import {
  computeDynamicTransferBuffer,
  estimateLegMetrics,
  getStationMetadata,
  haversineDistanceKm,
  SimulatedFeedProvider
} from "../src/index.js";

describe("station metadata & distanceModel", () => {
  it("resolves coordinates and junction flag for local Karnataka & South India stations", () => {
    const sbc = getStationMetadata("KSR Bengaluru");
    const mys = getStationMetadata("MYS");
    const sklr = getStationMetadata("Sakleshpur");

    expect(sbc?.code).toBe("SBC");
    expect(sbc?.isMajorJunction).toBe(true);
    expect(mys?.code).toBe("MYS");
    expect(mys?.lat).toBeCloseTo(12.3152, 3);
    expect(sklr?.code).toBe("SKLR");
    expect(sklr?.isMajorJunction).toBe(false);
    expect(getStationMetadata("Frostwick Junction")).toBeNull();
  });

  it("computes increasing rail distances, dwell times, and fog delay across longer corridors", () => {
    const sbcToMys = estimateLegMetrics("SBC", "MYS", { fogAffected: true });
    const mysToMaq = estimateLegMetrics("MYS", "MAQ", { fogAffected: true });
    const sbcToMas = estimateLegMetrics("SBC", "MAS", { fogAffected: true });
    const clearRun = estimateLegMetrics("SBC", "MAS", { fogAffected: false });

    expect(sbcToMys).not.toBeNull();
    expect(mysToMaq).not.toBeNull();
    expect(sbcToMas).not.toBeNull();
    expect(clearRun).not.toBeNull();

    // Haversine sanity check: SBC -> MYS is ~125 km straight line.
    expect(haversineDistanceKm(12.9781, 77.5697, 12.3152, 76.6448)).toBeGreaterThan(120);
    expect(haversineDistanceKm(12.9781, 77.5697, 12.3152, 76.6448)).toBeLessThan(135);

    expect(sbcToMas!.railDistanceKm).toBeGreaterThan(mysToMaq!.railDistanceKm);
    expect(mysToMaq!.railDistanceKm).toBeGreaterThan(sbcToMys!.railDistanceKm);
    expect(sbcToMas!.estimatedTravelMin).toBeGreaterThan(sbcToMys!.estimatedTravelMin);
    expect(sbcToMas!.estimatedTravelMin).toBeGreaterThan(clearRun!.estimatedTravelMin);
    expect(sbcToMas!.distanceUncertaintyMin).toBeGreaterThanOrEqual(
      sbcToMys!.distanceUncertaintyMin
    );
    expect(sbcToMas!.dwellMin).toBeGreaterThanOrEqual(sbcToMys!.dwellMin);
  });

  it("scales transfer buffer dynamically for major junctions and long legs while leaving unknown stations unchanged", () => {
    expect(
      computeDynamicTransferBuffer({
        basePlatformBufferMin: 8,
        transferStation: "Frostwick Junction",
        leg1DistanceKm: 300
      })
    ).toBe(8);

    expect(
      computeDynamicTransferBuffer({
        basePlatformBufferMin: 8,
        transferStation: "Sakleshpur",
        leg1DistanceKm: 100
      })
    ).toBe(8);

    expect(
      computeDynamicTransferBuffer({
        basePlatformBufferMin: 8,
        transferStation: "Mysuru Junction",
        leg1DistanceKm: 160
      })
    ).toBe(11);
  });

  it("scales SimulatedFeedProvider delay and label using corridor distance when coordinates are known", () => {
    const provider = new SimulatedFeedProvider();
    const shortLeg = provider.getFeedReading({
      leg1ServiceId: "CUSTOM-1",
      leg2ServiceId: "CUSTOM-2",
      leg1Origin: "KSR Bengaluru",
      leg1Destination: "Mysuru Junction",
      now: "2026-12-17T08:00:00Z"
    });
    const longLeg = provider.getFeedReading({
      leg1ServiceId: "CUSTOM-1",
      leg2ServiceId: "CUSTOM-2",
      leg1Origin: "KSR Bengaluru",
      leg1Destination: "Chennai Central",
      now: "2026-12-17T08:00:00Z"
    });

    expect(longLeg.leg1DelayMin).toBeGreaterThan(shortLeg.leg1DelayMin);
    expect(shortLeg.dataSource.mode).toBe("DEMO_SIMULATED");
    expect(shortLeg.dataSource.label).toContain("km est.");
    expect(longLeg.dataSource.label).toContain("km/h fog");
  });
});
