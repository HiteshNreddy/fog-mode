import type {
  ApiErrorResponse,
  CreateTripRequest,
  HealthResponse,
  MonitorRunResult,
  ScenariosResponse,
  SimulateTripRequest,
  SimulateTripResponse,
  TripResponse,
  TripsListResponse
} from "@fog-mode/shared";

export class BackendApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "BackendApiError";
  }
}

function defaultErrorCodeForStatus(status: number): string {
  switch (status) {
    case 400:
      return "INVALID_INPUT";
    case 404:
      return "NOT_FOUND";
    case 503:
      return "SERVICE_UNAVAILABLE";
    case 504:
      return "GATEWAY_TIMEOUT";
    default:
      return "HTTP_ERROR";
  }
}

async function parseJsonBody<T>(response: Response): Promise<T | ApiErrorResponse | null> {
  const text = await response.text();
  if (!text.trim()) {
    return null;
  }
  try {
    return JSON.parse(text) as T | ApiErrorResponse;
  } catch {
    return null;
  }
}

async function fetchJson<T>(
  input: string,
  options?: RequestInit & { timeoutMs?: number }
): Promise<T> {
  const controller = new AbortController();
  const { timeoutMs = 2500, headers, ...init } = options ?? {};
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(input, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(headers ?? {})
      },
      signal: controller.signal
    });

    const data = await parseJsonBody<T>(response);

    if (!response.ok) {
      const err = data as ApiErrorResponse | null;
      // Local dev proxy (Vite) returns 500/502 without JSON ApiErrorResponse when upstream :3001 is down.
      if (!err?.error && (response.status === 500 || response.status === 502)) {
        throw new BackendApiError(
          503,
          "BACKEND_UNREACHABLE",
          "Local backend API (/api) is currently unreachable."
        );
      }
      throw new BackendApiError(
        response.status,
        err?.error?.code ?? defaultErrorCodeForStatus(response.status),
        err?.error?.message ?? `Request failed with status ${response.status}.`
      );
    }

    if (data === null) {
      throw new BackendApiError(
        502,
        "INVALID_RESPONSE",
        "Backend returned an empty or invalid JSON response."
      );
    }

    return data as T;
  } catch (error) {
    if (error instanceof BackendApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new BackendApiError(504, "TIMEOUT", "Backend request timed out.");
    }
    throw new BackendApiError(
      503,
      "BACKEND_UNREACHABLE",
      "Local backend API (/api) is currently unreachable."
    );
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function checkBackendHealth(timeoutMs = 900): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/api/health", { method: "GET", timeoutMs });
}

export async function fetchScenarios(timeoutMs = 1500): Promise<ScenariosResponse> {
  return fetchJson<ScenariosResponse>("/api/scenarios", { method: "GET", timeoutMs });
}

export async function listBackendTrips(timeoutMs = 2500): Promise<TripsListResponse> {
  return fetchJson<TripsListResponse>("/api/trips", {
    method: "GET",
    timeoutMs
  });
}

export async function createBackendTrip(payload: CreateTripRequest): Promise<TripResponse> {
  return fetchJson<TripResponse>("/api/trips", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function getBackendTrip(tripId: string): Promise<TripResponse> {
  return fetchJson<TripResponse>(`/api/trips/${encodeURIComponent(tripId)}`, {
    method: "GET"
  });
}

export async function simulateBackendTrip(
  tripId: string,
  payload: SimulateTripRequest
): Promise<SimulateTripResponse> {
  return fetchJson<SimulateTripResponse>(
    `/api/trips/${encodeURIComponent(tripId)}/simulate`,
    {
      method: "POST",
      body: JSON.stringify(payload)
    }
  );
}

export async function runBackendMonitor(timeoutMs = 2500): Promise<MonitorRunResult> {
  return fetchJson<MonitorRunResult>("/api/monitor/run", {
    method: "POST",
    body: JSON.stringify({}),
    timeoutMs
  });
}
