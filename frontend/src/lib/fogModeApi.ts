import type {
  ApiErrorResponse,
  CreateTripRequest,
  HealthResponse,
  ScenariosResponse,
  SimulateTripRequest,
  SimulateTripResponse,
  TripResponse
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

async function fetchJson<T>(input: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = init?.timeoutMs ?? 2500;
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(input, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {})
      },
      signal: controller.signal
    });

    const data = (await response.json()) as T | ApiErrorResponse;
    if (!response.ok) {
      const err = data as ApiErrorResponse;
      throw new BackendApiError(
        response.status,
        err?.error?.code ?? "HTTP_ERROR",
        err?.error?.message ?? `Request failed with status ${response.status}.`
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
