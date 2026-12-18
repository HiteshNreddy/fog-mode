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

export type ApiTargetMode = "aws" | "local";
export type ApiTimeoutKind = "health" | "read" | "mutation";

export interface ApiConfiguration {
  readonly mode: ApiTargetMode;
  readonly baseUrl: string;
  readonly isRemote: boolean;
  readonly displayTarget: string;
  readonly configurationError: string | null;
}

export const API_TIMEOUT_DEFAULTS = {
  local: {
    health: 900,
    read: 2500,
    mutation: 2500
  },
  aws: {
    health: 5000,
    read: 5000,
    mutation: 10000
  }
} as const;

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

function isProductionEnv(): boolean {
  const env = import.meta.env as {
    readonly PROD?: boolean | string;
  };
  return env?.PROD === true || env?.PROD === "true";
}

export function getApiConfiguration(): ApiConfiguration {
  const raw = import.meta.env?.VITE_API_BASE_URL?.trim() ?? "";
  const normalized = raw.replace(/\/+$/, "");

  if (normalized.length > 0 && normalized !== "/api") {
    return {
      mode: "aws",
      baseUrl: normalized,
      isRemote: true,
      displayTarget: normalized,
      configurationError: null
    };
  }

  const configurationError = isProductionEnv()
    ? "Missing VITE_API_BASE_URL in production build: requests cannot fall back to '/api' without a Vite dev proxy. Configure VITE_API_BASE_URL with the deployed AWS API Gateway URL and rebuild."
    : null;

  return {
    mode: "local",
    baseUrl: "/api",
    isRemote: false,
    displayTarget: "/api (:3001)",
    configurationError
  };
}

export function resolveApiUrl(path: string): string {
  const { baseUrl } = getApiConfiguration();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

export function resolveApiTimeoutMs(
  kind: ApiTimeoutKind,
  explicitTimeoutMs?: number
): number {
  if (explicitTimeoutMs !== undefined) {
    return explicitTimeoutMs;
  }
  const { mode } = getApiConfiguration();
  return API_TIMEOUT_DEFAULTS[mode][kind];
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

function buildUnreachableMessage(config: ApiConfiguration): string {
  return config.isRemote
    ? `AWS backend API (${config.baseUrl}) is currently unreachable.`
    : "Local backend API (/api) is currently unreachable.";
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
  options?: RequestInit & { timeoutMs?: number; timeoutKind?: ApiTimeoutKind }
): Promise<T> {
  const config = getApiConfiguration();
  if (config.configurationError !== null) {
    throw new BackendApiError(500, "MISSING_API_BASE_URL", config.configurationError);
  }

  const controller = new AbortController();
  const { timeoutMs: explicitTimeout, timeoutKind = "read", headers, ...init } = options ?? {};
  const timeoutMs = resolveApiTimeoutMs(timeoutKind, explicitTimeout);
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const requestHeaders = new Headers(headers);
  if (init.body !== undefined && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  try {
    const response = await fetch(input, {
      ...init,
      ...(Array.from(requestHeaders.keys()).length > 0 ? { headers: requestHeaders } : {}),
      signal: controller.signal
    });

    const data = await parseJsonBody<T>(response);

    if (!response.ok) {
      const err = data as ApiErrorResponse | null;
      // Local dev proxy (Vite) returns 500/502 without JSON ApiErrorResponse when upstream :3001 is down.
      if (!config.isRemote && !err?.error && (response.status === 500 || response.status === 502)) {
        throw new BackendApiError(
          503,
          "BACKEND_UNREACHABLE",
          buildUnreachableMessage(config)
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
      buildUnreachableMessage(config)
    );
  } finally {
    globalThis.clearTimeout(timer);
  }
}

let inFlightDefaultHealthProbe: {
  readonly url: string;
  readonly promise: Promise<HealthResponse>;
} | null = null;

export async function checkBackendHealth(timeoutMs?: number): Promise<HealthResponse> {
  const url = resolveApiUrl("/health");
  if (timeoutMs === undefined) {
    if (inFlightDefaultHealthProbe && inFlightDefaultHealthProbe.url === url) {
      return inFlightDefaultHealthProbe.promise;
    }
    const promise = fetchJson<HealthResponse>(url, {
      method: "GET",
      timeoutKind: "health"
    }).finally(() => {
      if (inFlightDefaultHealthProbe?.promise === promise) {
        inFlightDefaultHealthProbe = null;
      }
    });
    inFlightDefaultHealthProbe = { url, promise };
    return promise;
  }

  return fetchJson<HealthResponse>(url, {
    method: "GET",
    timeoutKind: "health",
    timeoutMs
  });
}

export async function fetchScenarios(timeoutMs?: number): Promise<ScenariosResponse> {
  return fetchJson<ScenariosResponse>(resolveApiUrl("/scenarios"), {
    method: "GET",
    timeoutKind: "read",
    ...(timeoutMs !== undefined ? { timeoutMs } : {})
  });
}

export async function listBackendTrips(timeoutMs?: number): Promise<TripsListResponse> {
  return fetchJson<TripsListResponse>(resolveApiUrl("/trips"), {
    method: "GET",
    timeoutKind: "read",
    ...(timeoutMs !== undefined ? { timeoutMs } : {})
  });
}

export async function createBackendTrip(
  payload: CreateTripRequest,
  timeoutMs?: number
): Promise<TripResponse> {
  return fetchJson<TripResponse>(resolveApiUrl("/trips"), {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutKind: "mutation",
    ...(timeoutMs !== undefined ? { timeoutMs } : {})
  });
}

export async function getBackendTrip(
  tripId: string,
  timeoutMs?: number
): Promise<TripResponse> {
  return fetchJson<TripResponse>(resolveApiUrl(`/trips/${encodeURIComponent(tripId)}`), {
    method: "GET",
    timeoutKind: "read",
    ...(timeoutMs !== undefined ? { timeoutMs } : {})
  });
}

export async function simulateBackendTrip(
  tripId: string,
  payload: SimulateTripRequest,
  timeoutMs?: number
): Promise<SimulateTripResponse> {
  return fetchJson<SimulateTripResponse>(
    resolveApiUrl(`/trips/${encodeURIComponent(tripId)}/simulate`),
    {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutKind: "mutation",
      ...(timeoutMs !== undefined ? { timeoutMs } : {})
    }
  );
}

export async function runBackendMonitor(timeoutMs?: number): Promise<MonitorRunResult> {
  return fetchJson<MonitorRunResult>(resolveApiUrl("/monitor/run"), {
    method: "POST",
    body: JSON.stringify({}),
    timeoutKind: "mutation",
    ...(timeoutMs !== undefined ? { timeoutMs } : {})
  });
}
