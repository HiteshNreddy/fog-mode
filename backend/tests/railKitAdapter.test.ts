import { describe, expect, it, vi } from "vitest";
import {
  formatIstDdMmYyyy,
  isFiveDigitTrainNumber,
  normalizeRailKitTimestamp,
  RailKitAdapter,
  type RailKitSdkClient
} from "../src/adapters/railKitAdapter.js";
import { DEMO_TIMETABLE } from "../src/data/timetable.js";
import { LocalNotificationAdapter } from "../src/providers/localNotificationAdapter.js";
import { createHealthStatus } from "../src/index.js";
import { createRuntimeContainer } from "../src/handlers/container.js";
import { createBackendContainer, createHttpDispatcher } from "../src/handlers/httpRouter.js";
import { RailKitFeedProvider } from "../src/providers/railKitFeedProvider.js";
import { SimulatedFeedProvider } from "../src/providers/simulatedFeed.js";
import { InMemoryAlertRepository } from "../src/repositories/inMemoryAlertRepository.js";
import { InMemoryTripRepository } from "../src/repositories/inMemoryTripRepository.js";
import { AlertEngine } from "../src/services/alertEngine.js";
import { TripService } from "../src/services/tripService.js";

function makeMockSdk(overrides: Partial<RailKitSdkClient> = {}): RailKitSdkClient {
  return {
    configure: vi.fn(),
    trackTrain: vi.fn(async () => ({
      success: true,
      data: {
        delayMin: 12,
        lastUpdate: "2026-12-18 14:20:00",
        platform: "2",
        nextHalt: "Mandya"
      }
    })),
    searchTrainBetweenStations: vi.fn(async () => ({
      success: true,
      data: [
        {
          trainNumber: "16021",
          trainName: "Kaveri Express",
          fromStationName: "KSR Bengaluru",
          toStationName: "Mysuru Junction",
          departureTime: "06:45",
          arrivalTime: "09:30",
          platform: "2"
        }
      ]
    })),
    ...overrides
  };
}

describe("RailKitAdapter & RailKitFeedProvider", () => {
  it("validates 5-digit train numbers and formats IST DD-MM-YYYY dates", () => {
    expect(isFiveDigitTrainNumber("16021")).toBe(true);
    expect(isFiveDigitTrainNumber("FM-165")).toBe(false);
    expect(isFiveDigitTrainNumber("1234")).toBe(false);
    expect(formatIstDdMmYyyy(Date.parse("2026-12-18T18:45:00Z"))).toBe("19-12-2026");
    expect(normalizeRailKitTimestamp("2026-12-18 14:20:00")).toBe("2026-12-18T14:20:00+05:30");
    expect(normalizeRailKitTimestamp("")).toBeNull();
  });

  it("skips SDK and falls back to DEMO_SIMULATED when RAILKIT_API_KEY is unset", async () => {
    const sdk = makeMockSdk();
    const provider = new RailKitFeedProvider({ env: {}, sdk });

    const reading = await provider.getFeedReading({
      leg1ServiceId: "16021",
      leg2ServiceId: "16585",
      fallbackDelayMin: 4,
      now: "2026-12-18T09:00:00Z"
    });

    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.trackTrain).not.toHaveBeenCalled();
    expect(reading.dataSource.mode).toBe("DEMO_SIMULATED");
    expect(reading.dataSource.label).toContain("fallback: MISSING_API_KEY");
    expect(reading.leg1DelayMin).toBe(4);
  });

  it("skips SDK for synthetic FM-* IDs even when RAILKIT_API_KEY is set", async () => {
    const sdk = makeMockSdk();
    const adapter = new RailKitAdapter({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk
    });

    const res = await adapter.getLiveTrainStatus("FM-165");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("NON_FIVE_DIGIT_ID");
    }
    expect(sdk.trackTrain).not.toHaveBeenCalled();
  });

  it("lazily configures SDK, caches responses within TTL, and enforces monthly quota guard", async () => {
    let nowMs = Date.parse("2026-12-18T09:00:00Z");
    const sdk = makeMockSdk();
    const adapter = new RailKitAdapter({
      env: { RAILKIT_API_KEY: "test-key", RAILKIT_MAX_MONTHLY_CALLS: "2" },
      sdk,
      clock: () => new Date(nowMs),
      cacheTtlMs: 5 * 60_000
    });

    const first = await adapter.getLiveTrainStatus("16021");
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.delayMin).toBe(12);
      expect(first.lastUpdateAt).toBe("2026-12-18T14:20:00+05:30");
      expect(first.fromCache).toBe(false);
    }
    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.configure).toHaveBeenCalledWith("test-key");

    // Second call within TTL hits cache and does not burn quota
    nowMs += 60_000;
    const cached = await adapter.getLiveTrainStatus("16021");
    expect(cached.ok).toBe(true);
    if (cached.ok) {
      expect(cached.fromCache).toBe(true);
    }
    expect(sdk.trackTrain).toHaveBeenCalledTimes(1);
    expect(adapter.getQuotaStats().callsUsed).toBe(1);

    // Second distinct call succeeds (2 of 2)
    const second = await adapter.getLiveTrainStatus("16591");
    expect(second.ok).toBe(true);
    expect(adapter.getQuotaStats().callsUsed).toBe(2);

    // Third distinct call trips quota guard without calling SDK
    const third = await adapter.getLiveTrainStatus("20607");
    expect(third.ok).toBe(false);
    if (!third.ok) {
      expect(third.reason).toBe("QUOTA_GUARD_REACHED");
    }
    expect(sdk.trackTrain).toHaveBeenCalledTimes(2);
  });

  it("falls back cleanly to DEMO_SIMULATED on 429 rate-limit, timeout, or missing lastUpdate", async () => {
    const rateLimitedSdk = makeMockSdk({
      trackTrain: vi.fn(async () => ({ success: false, statusCode: 429, error: "Rate limited" }))
    });
    const provider1 = new RailKitFeedProvider({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk: rateLimitedSdk
    });
    const fallback1 = await provider1.getFeedReading({
      leg1ServiceId: "16021",
      leg2ServiceId: "16585",
      fallbackDelayMin: 7,
      now: "2026-12-18T09:00:00Z"
    });
    expect(fallback1.dataSource.mode).toBe("DEMO_SIMULATED");
    expect(fallback1.dataSource.label).toContain("fallback: HTTP_ERROR");
    expect(fallback1.leg1DelayMin).toBe(7);

    const missingTimestampSdk = makeMockSdk({
      trackTrain: vi.fn(async () => ({ success: true, data: { delayMin: 5 } }))
    });
    const adapter2 = new RailKitAdapter({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk: missingTimestampSdk
    });
    const res2 = await adapter2.getLiveTrainStatus("16021");
    expect(res2.ok).toBe(false);
    if (!res2.ok) {
      expect(res2.reason).toBe("MISSING_LAST_UPDATE");
    }

    const slowSdk = makeMockSdk({
      trackTrain: vi.fn(
        () => new Promise((resolve) => setTimeout(() => resolve({ success: true }), 200))
      )
    });
    const adapter3 = new RailKitAdapter({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk: slowSdk,
      timeoutMs: 20
    });
    const res3 = await adapter3.getLiveTrainStatus("16021");
    expect(res3.ok).toBe(false);
    if (!res3.ok) {
      expect(res3.reason).toBe("TIMEOUT");
    }
  });

  it("returns LIVE_RAILKIT when live status succeeds and caches getTrainsBetween", async () => {
    const sdk = makeMockSdk();
    const provider = new RailKitFeedProvider({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk
    });

    const reading = await provider.getFeedReading({
      leg1ServiceId: "16021",
      leg2ServiceId: "16585",
      now: "2026-12-18T09:00:00Z"
    });

    expect(reading.dataSource.mode).toBe("LIVE_RAILKIT");
    expect(reading.leg1DelayMin).toBe(12);

    const between1 = await provider.getAdapter().getTrainsBetween("SBC", "MYS");
    const between2 = await provider.getAdapter().getTrainsBetween("SBC", "MYS");
    expect(between1.ok).toBe(true);
    expect(between2.ok).toBe(true);
    if (between1.ok && between2.ok) {
      expect(between1.trains[0]?.serviceId).toBe("16021");
      expect(between2.fromCache).toBe(true);
    }
    expect(sdk.searchTrainBetweenStations).toHaveBeenCalledTimes(1);
  });

  it("wires LIVE_RAILKIT status and RailKit backup trains end-to-end through TripService, falling back to DEMO_TIMETABLE", async () => {
    const sdk = makeMockSdk({
      trackTrain: vi.fn(async () => ({
        success: true,
        data: {
          delayMin: 25,
          lastUpdate: "2026-12-18 06:50:00",
          platform: "2"
        }
      })),
      searchTrainBetweenStations: vi.fn(async () => ({
        success: true,
        data: [
          {
            trainNumber: "16585",
            trainName: "SMVB–Murdeshwar Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "14:20",
            arrivalTime: "21:10",
            platform: "2"
          }
        ]
      }))
    });

    const fixedClock = () => new Date("2026-12-18T01:22:00Z"); // 06:52 IST
    const tripRepository = new InMemoryTripRepository();
    const alertRepository = new InMemoryAlertRepository();
    const alertEngine = new AlertEngine(alertRepository, new LocalNotificationAdapter());
    const feedProvider = new RailKitFeedProvider({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk,
      clock: fixedClock
    });
    const tripService = new TripService({
      tripRepository,
      alertRepository,
      alertEngine,
      feedProvider,
      timetable: DEMO_TIMETABLE,
      clock: fixedClock
    });

    const created = await tripService.createTrip({
      journey: {
        userBufferMin: 4,
        leg1: {
          serviceId: "16021",
          lineName: "Kaveri Express",
          origin: "KSR Bengaluru",
          destination: "Mysuru Junction",
          scheduledTime: "2026-12-18T06:30:00+05:30",
          estimatedDelayMin: 0,
          platform: "2"
        },
        leg2: {
          serviceId: "FM-268",
          lineName: "Western Ghats Express",
          origin: "Mysuru Junction",
          destination: "Mangaluru Central",
          scheduledTime: "2026-12-18T06:51:00+05:30",
          estimatedDelayMin: 0,
          platform: "4"
        }
      },
      now: "2026-12-18T06:52:00+05:30"
    });

    expect(created.dataSource.mode).toBe("LIVE_RAILKIT");
    expect(created.dataSource.lastUpdateAt).toBe("2026-12-18T06:50:00+05:30");
    expect(created.dataSource.dataAgeMin).toBe(2);
    expect(created.trip.assessment.state).toBe("MISSED");
    expect(created.trip.assessment.nextFeasibleService?.service.serviceId).toBe("16585");
    expect(created.trip.assessment.nextFeasibleService?.service.dataMode).toBe("LIVE_RAILKIT");

    const fetched = await tripService.getTrip(created.trip.tripId);
    expect(fetched.dataSource.mode).toBe("LIVE_RAILKIT");

    // When RailKit backup search fails, TripService falls back to DEMO_TIMETABLE cleanly
    const failingBackupSdk = makeMockSdk({
      trackTrain: vi.fn(async () => ({
        success: true,
        data: {
          delayMin: 25,
          lastUpdate: "2026-12-18 06:50:00",
          platform: "2"
        }
      })),
      searchTrainBetweenStations: vi.fn(async () => ({
        success: false,
        statusCode: 429,
        error: "Rate limited"
      }))
    });
    const fallbackProvider = new RailKitFeedProvider({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk: failingBackupSdk,
      clock: fixedClock
    });
    const fallbackService = new TripService({
      tripRepository: new InMemoryTripRepository(),
      alertRepository: new InMemoryAlertRepository(),
      alertEngine: new AlertEngine(new InMemoryAlertRepository(), new LocalNotificationAdapter()),
      feedProvider: fallbackProvider,
      timetable: DEMO_TIMETABLE,
      clock: fixedClock
    });

    const withFallbackBackup = await fallbackService.createTrip({
      journey: created.trip.journey,
      now: "2026-12-18T06:52:00+05:30"
    });
    expect(withFallbackBackup.dataSource.mode).toBe("LIVE_RAILKIT");
    expect(withFallbackBackup.trip.assessment.nextFeasibleService?.service.serviceId).toBe(
      "FM-272"
    );
    expect(withFallbackBackup.trip.assessment.nextFeasibleService?.service.dataMode).toBe(
      "DEMO_SIMULATED"
    );
  });

  it("defaults createBackendContainer and createRuntimeContainer to SimulatedFeedProvider even if RAILKIT_API_KEY is set", async () => {
    const localDefault = createBackendContainer();
    expect(localDefault.feedProvider).toBeInstanceOf(SimulatedFeedProvider);

    const runtimeDefault = createRuntimeContainer({
      env: { RAILKIT_API_KEY: "test-key" }
    });
    expect(runtimeDefault.feedProvider).toBeInstanceOf(SimulatedFeedProvider);

    const dispatcher = createHttpDispatcher({ container: runtimeDefault });
    const healthRes = await dispatcher.dispatch({ method: "GET", path: "/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(JSON.parse(healthRes.body).dataMode).toBe("DEMO_SIMULATED");
    expect(createHealthStatus(new Date("2026-12-18T00:00:00Z")).dataMode).toBe("DEMO_SIMULATED");

    expect(() =>
      createRuntimeContainer({
        env: { FEED_BACKEND: "railkit" }
      })
    ).toThrow(/RAILKIT_API_KEY/);

    const explicitRailKit = createRuntimeContainer({
      env: { FEED_BACKEND: "railkit", RAILKIT_API_KEY: "test-key" }
    });
    expect(explicitRailKit.feedProvider).toBeInstanceOf(RailKitFeedProvider);

    const railKitDispatcher = createHttpDispatcher({ container: explicitRailKit });
    const liveHealthRes = await railKitDispatcher.dispatch({ method: "GET", path: "/health" });
    expect(liveHealthRes.statusCode).toBe(200);
    expect(JSON.parse(liveHealthRes.body).dataMode).toBe("LIVE_RAILKIT");
  });

  it("excludes RailKit backup candidates with missing or invalid arrival times and preserves valid/overnight candidates without fabricating timestamps", async () => {
    const sdk = makeMockSdk({
      searchTrainBetweenStations: vi.fn(async () => ({
        success: true,
        data: [
          {
            trainNumber: "16585",
            trainName: "Valid Daytime Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "14:20",
            arrivalTime: "21:10",
            platform: "2"
          },
          {
            trainNumber: "16586",
            trainName: "Missing Arrival Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "15:00",
            platform: "3"
          },
          {
            trainNumber: "16587",
            trainName: "Blank Arrival Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "16:00",
            arrivalTime: "   "
          },
          {
            trainNumber: "16588",
            trainName: "Malformed Arrival Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "17:00",
            arrivalTime: "TBD"
          },
          {
            trainNumber: "16589",
            trainName: "OutOfRange Arrival Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "18:00",
            arrivalTime: "25:99"
          },
          {
            trainNumber: "16590",
            trainName: "Invalid Departure Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "29:00",
            arrivalTime: "23:00"
          },
          {
            trainNumber: "16591",
            trainName: "Overnight Express",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "22:45",
            arrivalTime: "05:30",
            platform: "1"
          }
        ]
      }))
    });

    const provider = new RailKitFeedProvider({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk
    });

    const result = await provider.getBackupServices({
      origin: "Mysuru Junction",
      destination: "Mangaluru Central",
      leg2ScheduledTime: "2026-12-18T06:51:00+05:30"
    });

    expect(result.source).toBe("LIVE_RAILKIT");
    expect(result.services.map((s) => s.serviceId)).toEqual(["16585", "16591"]);
    expect(result.services).toEqual([
      {
        serviceId: "16585",
        lineName: "Valid Daytime Express",
        origin: "Mysuru Junction",
        destination: "Mangaluru Central",
        scheduledDeparture: "2026-12-18T14:20:00+05:30",
        scheduledArrival: "2026-12-18T21:10:00+05:30",
        platform: "2",
        dataMode: "LIVE_RAILKIT"
      },
      {
        serviceId: "16591",
        lineName: "Overnight Express",
        origin: "Mysuru Junction",
        destination: "Mangaluru Central",
        scheduledDeparture: "2026-12-18T22:45:00+05:30",
        scheduledArrival: "2026-12-19T05:30:00+05:30",
        platform: "1",
        dataMode: "LIVE_RAILKIT"
      }
    ]);

    // When every RailKit candidate has missing/invalid arrival times, nothing is fabricated as LIVE_RAILKIT
    const onlyBadSdk = makeMockSdk({
      searchTrainBetweenStations: vi.fn(async () => ({
        success: true,
        data: [
          {
            trainNumber: "16592",
            trainName: "No Arrival Train",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "08:00"
          },
          {
            trainNumber: "16593",
            trainName: "Bad Arrival Train",
            fromStationName: "Mysuru Junction",
            toStationName: "Mangaluru Central",
            departureTime: "09:00",
            arrivalTime: "99:99"
          }
        ]
      }))
    });
    const badProvider = new RailKitFeedProvider({
      env: { RAILKIT_API_KEY: "test-key" },
      sdk: onlyBadSdk
    });
    const emptyResult = await badProvider.getBackupServices({
      origin: "Mysuru Junction",
      destination: "Mangaluru Central",
      leg2ScheduledTime: "2026-12-18T06:51:00+05:30"
    });
    expect(emptyResult.source).toBe("DEMO_SIMULATED");
    expect(emptyResult.services).toEqual([]);
  });
});
