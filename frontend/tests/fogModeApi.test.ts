import type { MonitorRunResult, TripsListResponse } from "@fog-mode/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_TIMEOUT_DEFAULTS,
  BackendApiError,
  checkBackendHealth,
  getApiConfiguration,
  listBackendTrips,
  resolveApiTimeoutMs,
  resolveApiUrl,
  runBackendMonitor
} from "../src/lib/fogModeApi.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("fogModeApi client", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("calls GET /api/trips in listBackendTrips and returns TripsListResponse", async () => {
    const dataSource = {
      mode: "DEMO_SIMULATED",
      label: "DEMO_SIMULATED simulated rail feed",
      lastUpdateAt: "2026-12-17T06:24:00+05:30",
      fetchedAt: "2026-12-17T06:25:00+05:30",
      dataAgeMin: 1,
      isStale: false
    } as const;

    const journey = {
      userBufferMin: 4,
      leg1: {
        serviceId: "FM-165",
        lineName: "Kaveri Express",
        origin: "Bengaluru City",
        destination: "Mysuru Junction",
        scheduledTime: "2026-12-17T06:30:00+05:30",
        estimatedDelayMin: 3,
        platform: "2"
      },
      leg2: {
        serviceId: "FM-268",
        lineName: "Western Ghats Express",
        origin: "Mysuru Junction",
        destination: "Mangaluru Central",
        scheduledTime: "2026-12-17T06:51:00+05:30",
        estimatedDelayMin: 0,
        platform: "4"
      }
    };

    const payload: TripsListResponse = {
      dataSource,
      trips: [
        {
          tripId: "trip-1",
          journey,
          currentDelayMin: 3,
          active: true,
          stateEpoch: 1,
          assessment: {
            state: "AT_RISK",
            summary: "Connection is at risk due to platform transfer margin.",
            margins: {
              platformRelation: "different",
              platformBufferMin: 8,
              userBufferMin: 4,
              transferNeededMin: 12,
              predictedArrival1: "2026-12-17T06:33:00+05:30",
              dataAgeMin: 1,
              uncertaintyMin: 2,
              slackMin: 6,
              bestCaseSlackMin: 8,
              worstCaseSlackMin: 4
            },
            reasons: [],
            nextFeasibleService: null,
            dataSource
          },
          createdAt: "2026-12-17T06:20:00+05:30",
          updatedAt: "2026-12-17T06:25:00+05:30"
        }
      ]
    };

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(payload, 200));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listBackendTrips();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/trips");
    expect(init?.method).toBe("GET");
    const reqHeaders = new Headers(init?.headers);
    expect(reqHeaders.has("Content-Type")).toBe(false);
    expect(result).toEqual(payload);
  });

  it("calls POST /api/monitor/run in runBackendMonitor and returns MonitorRunResult", async () => {
    const payload: MonitorRunResult = {
      evaluatedCount: 1,
      transitionsDetected: 1,
      alertsRecorded: 1,
      duplicatesSuppressed: 0,
      evaluatedAt: "2026-12-17T06:27:00+05:30",
      dataSource: {
        mode: "DEMO_SIMULATED",
        label: "DEMO_SIMULATED simulated rail feed",
        lastUpdateAt: "2026-12-17T06:24:00+05:30",
        fetchedAt: "2026-12-17T06:27:00+05:30",
        dataAgeMin: 3,
        isStale: false
      }
    };

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(payload, 200));
    vi.stubGlobal("fetch", fetchMock);

    const result = await runBackendMonitor();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/monitor/run");
    expect(init?.method).toBe("POST");
    const reqHeaders = new Headers(init?.headers);
    expect(reqHeaders.get("Content-Type")).toBe("application/json");
    expect(result).toEqual(payload);
  });

  it("maps 400 and 404 JSON error responses cleanly to BackendApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: "INVALID_INPUT",
              message: "userBufferMin must be between 0 and 60."
            }
          },
          400
        )
      )
    );

    await expect(listBackendTrips()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 400,
      code: "INVALID_INPUT",
      message: "userBufferMin must be between 0 and 60."
    });

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: "TRIP_NOT_FOUND",
              message: "Trip trip-missing was not found."
            }
          },
          404
        )
      )
    );

    await expect(runBackendMonitor()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 404,
      code: "TRIP_NOT_FOUND",
      message: "Trip trip-missing was not found."
    });
  });

  it("preserves 503 and 504 HTTP statuses even when error bodies are non-JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response("Service Unavailable", {
          status: 503,
          headers: { "Content-Type": "text/plain" }
        })
      )
    );

    await expect(listBackendTrips()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Request failed with status 503."
    });

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response("Gateway Timeout", {
          status: 504,
          headers: { "Content-Type": "text/plain" }
        })
      )
    );

    await expect(runBackendMonitor()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 504,
      code: "GATEWAY_TIMEOUT",
      message: "Request failed with status 504."
    });
  });

  it("maps non-JSON proxy 500/502 errors to 503 BACKEND_UNREACHABLE while preserving JSON 500 errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 500 }))
    );

    await expect(listBackendTrips()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 503,
      code: "BACKEND_UNREACHABLE"
    });

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse(
          { error: { code: "INTERNAL_ERROR", message: "Unexpected server error." } },
          500
        )
      )
    );

    await expect(listBackendTrips()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 500,
      code: "INTERNAL_ERROR"
    });
  });

  it("maps 200 non-JSON responses to 502 INVALID_RESPONSE", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response("<html>not json</html>", {
          status: 200,
          headers: { "Content-Type": "text/html" }
        })
      )
    );

    await expect(listBackendTrips()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 502,
      code: "INVALID_RESPONSE"
    });
  });

  it("maps network failures to 503 BACKEND_UNREACHABLE and AbortError/timeouts to 504 TIMEOUT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"))
    );

    await expect(listBackendTrips()).rejects.toMatchObject({
      name: "BackendApiError",
      statusCode: 503,
      code: "BACKEND_UNREACHABLE"
    });

    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>((_input, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const abortError = new Error("The operation was aborted.");
            abortError.name = "AbortError";
            reject(abortError);
          });
        });
      })
    );

    const pending = listBackendTrips(100);
    const assertion = expect(pending).rejects.toBeInstanceOf(BackendApiError);
    await vi.advanceTimersByTimeAsync(150);
    await assertion;
    await expect(pending).rejects.toMatchObject({
      statusCode: 504,
      code: "TIMEOUT"
    });
  });

  it("resolves local /api and remote AWS URLs, normalizes trailing slashes, and applies mode-specific timeouts", () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    expect(getApiConfiguration()).toEqual({
      mode: "local",
      baseUrl: "/api",
      isRemote: false,
      displayTarget: "/api (:3001)",
      configurationError: null
    });
    expect(resolveApiUrl("trips")).toBe("/api/trips");
    expect(resolveApiTimeoutMs("health")).toBe(API_TIMEOUT_DEFAULTS.local.health);
    expect(resolveApiTimeoutMs("read")).toBe(API_TIMEOUT_DEFAULTS.local.read);
    expect(resolveApiTimeoutMs("mutation")).toBe(API_TIMEOUT_DEFAULTS.local.mutation);
    expect(resolveApiTimeoutMs("mutation", 420)).toBe(420);

    vi.stubEnv(
      "VITE_API_BASE_URL",
      "  https://ang1236qo1.execute-api.ap-south-1.amazonaws.com///  "
    );
    expect(getApiConfiguration()).toEqual({
      mode: "aws",
      baseUrl: "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com",
      isRemote: true,
      displayTarget: "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com",
      configurationError: null
    });
    expect(resolveApiUrl("/health")).toBe(
      "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com/health"
    );
    expect(resolveApiTimeoutMs("health")).toBe(API_TIMEOUT_DEFAULTS.aws.health);
    expect(resolveApiTimeoutMs("read")).toBe(API_TIMEOUT_DEFAULTS.aws.read);
    expect(resolveApiTimeoutMs("mutation")).toBe(API_TIMEOUT_DEFAULTS.aws.mutation);
    expect(resolveApiTimeoutMs("health", 750)).toBe(750);
  });

  it("coalesces concurrent default startup health probes and reports AWS target in network errors", async () => {
    vi.stubEnv(
      "VITE_API_BASE_URL",
      "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com/"
    );

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      jsonResponse({
        status: "ok",
        service: "fog-mode-backend",
        dataMode: "DEMO_SIMULATED",
        timestamp: "2026-12-18T08:15:00.000Z"
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const [h1, h2] = await Promise.all([checkBackendHealth(), checkBackendHealth()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(h1.dataMode).toBe("DEMO_SIMULATED");
    expect(h2.status).toBe("ok");

    // Subsequent probe after completion runs freshly
    await checkBackendHealth();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Network failure identifies AWS backend endpoint accurately
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"))
    );
    await expect(listBackendTrips()).rejects.toMatchObject({
      statusCode: 503,
      code: "BACKEND_UNREACHABLE",
      message:
        "AWS backend API (https://ang1236qo1.execute-api.ap-south-1.amazonaws.com) is currently unreachable."
    });
  });

  it("reports actionable MISSING_API_BASE_URL error in production builds without VITE_API_BASE_URL", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    vi.stubEnv("PROD", true);
    vi.stubEnv("VITE_API_BASE_URL", "");
    expect(getApiConfiguration().configurationError).toContain("VITE_API_BASE_URL");
    await expect(listBackendTrips()).rejects.toMatchObject({
      statusCode: 500,
      code: "MISSING_API_BASE_URL"
    });
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv("VITE_API_BASE_URL", "/api");
    expect(getApiConfiguration().configurationError).toContain("VITE_API_BASE_URL");
    await expect(checkBackendHealth()).rejects.toMatchObject({
      statusCode: 500,
      code: "MISSING_API_BASE_URL"
    });
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv(
      "VITE_API_BASE_URL",
      "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com"
    );
    expect(getApiConfiguration().configurationError).toBeNull();
  });
});
