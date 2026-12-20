import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  ApiErrorResponse,
  CreateTripRequest,
  DataMode,
  MonitorRunResult,
  ScenariosResponse,
  SimulateTripRequest
} from "@fog-mode/shared";
import { RiskValidationError } from "../core/riskEngine.js";
import { SCENARIO_PRESETS } from "../data/scenarios.js";
import { DEMO_TIMETABLE } from "../data/timetable.js";
import { createHealthStatus } from "../index.js";
import type { FeedProvider } from "../providers/feedProvider.js";
import { LiveFeedProvider } from "../providers/liveFeedProvider.js";
import { LocalNotificationAdapter } from "../providers/localNotificationAdapter.js";
import type { NotificationAdapter } from "../providers/notificationAdapter.js";
import { RailKitFeedProvider } from "../providers/railKitFeedProvider.js";
import { SimulatedFeedProvider } from "../providers/simulatedFeed.js";
import type { AlertRepository } from "../repositories/alertRepository.js";
import { InMemoryAlertRepository } from "../repositories/inMemoryAlertRepository.js";
import { InMemoryTripRepository } from "../repositories/inMemoryTripRepository.js";
import { TripConcurrencyError, type TripRepository } from "../repositories/tripRepository.js";
import { AlertEngine } from "../services/alertEngine.js";
import { TripNotFoundError, TripService } from "../services/tripService.js";
import { MonitorHandler } from "./monitor.js";

const MAX_BODY_BYTES = 1_048_576;

class HttpRequestError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "HttpRequestError";
  }
}

export interface BackendContainer {
  readonly tripRepository: TripRepository;
  readonly alertRepository: AlertRepository;
  readonly feedProvider: FeedProvider;
  readonly notificationAdapter: NotificationAdapter;
  readonly alertEngine: AlertEngine;
  readonly tripService: TripService;
  readonly monitorHandler: MonitorHandler;
  readonly clock: () => Date;
}

export interface LocalBackendContainer extends BackendContainer {
  readonly tripRepository: InMemoryTripRepository;
  readonly alertRepository: InMemoryAlertRepository;
  readonly feedProvider: SimulatedFeedProvider | RailKitFeedProvider;
  readonly notificationAdapter: LocalNotificationAdapter;
}

export interface HttpRouterOptions {
  readonly corsOrigin?: string | readonly string[];
  readonly clock?: () => Date;
  readonly container?: BackendContainer;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly monitorRunCooldownSeconds?: number;
  readonly enablePublicMonitorRun?: boolean;
}

export interface DispatchHttpInput {
  readonly method: string;
  readonly path: string;
  readonly origin?: string | undefined;
  readonly rawBody?: string | undefined;
}

export interface DispatchHttpOutput {
  readonly statusCode: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

export function createBackendContainer(
  clock: () => Date = () => new Date()
): LocalBackendContainer {
  const tripRepository = new InMemoryTripRepository();
  const alertRepository = new InMemoryAlertRepository();
  const feedProvider = new SimulatedFeedProvider();
  const notificationAdapter = new LocalNotificationAdapter();
  const alertEngine = new AlertEngine(alertRepository, notificationAdapter);
  const tripService = new TripService({
    tripRepository,
    alertRepository,
    alertEngine,
    feedProvider,
    timetable: DEMO_TIMETABLE,
    clock
  });
  const monitorHandler = new MonitorHandler({
    tripRepository,
    tripService,
    clock
  });

  return {
    tripRepository,
    alertRepository,
    feedProvider,
    notificationAdapter,
    alertEngine,
    tripService,
    monitorHandler,
    clock
  };
}

function parseAllowedOrigins(
  corsOrigin: string | readonly string[] | undefined
): readonly string[] {
  if (corsOrigin === undefined) {
    return ["*"];
  }
  const rawList: readonly string[] =
    typeof corsOrigin === "string" ? corsOrigin.split(",") : corsOrigin;
  const cleaned = rawList
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  return cleaned.length > 0 ? cleaned : ["*"];
}

function resolveAllowOrigin(
  requestOrigin: string | undefined,
  allowedOrigins: readonly string[]
): string | undefined {
  if (allowedOrigins.includes("*")) {
    return "*";
  }
  const trimmedOrigin = requestOrigin?.trim();
  if (trimmedOrigin) {
    return allowedOrigins.includes(trimmedOrigin) ? trimmedOrigin : undefined;
  }
  return allowedOrigins[0];
}

function corsHeaders(
  allowOrigin: string | undefined,
  includeVaryOrigin: boolean,
  includeContentType = true
): Record<string, string> {
  return {
    ...(includeContentType ? { "Content-Type": "application/json; charset=utf-8" } : {}),
    ...(allowOrigin !== undefined ? { "Access-Control-Allow-Origin": allowOrigin } : {}),
    ...(includeVaryOrigin ? { Vary: "Origin" } : {}),
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };
}

function jsonResponse(
  statusCode: number,
  body: unknown,
  allowOrigin: string | undefined,
  includeVaryOrigin: boolean
): DispatchHttpOutput {
  return {
    statusCode,
    headers: corsHeaders(allowOrigin, includeVaryOrigin, true),
    body: JSON.stringify(body)
  };
}

function errorResponse(
  statusCode: number,
  code: string,
  message: string,
  allowOrigin: string | undefined,
  includeVaryOrigin: boolean
): DispatchHttpOutput {
  const errorBody: ApiErrorResponse = {
    error: { code, message }
  };
  return jsonResponse(statusCode, errorBody, allowOrigin, includeVaryOrigin);
}

function parseJsonPayload<T>(rawBody: string | undefined): T {
  if (rawBody !== undefined && Buffer.byteLength(rawBody, "utf-8") > MAX_BODY_BYTES) {
    throw new HttpRequestError(413, "PAYLOAD_TOO_LARGE", "Request body exceeds 1 MB limit.");
  }

  const trimmed = (rawBody ?? "").trim();
  if (trimmed.length === 0) {
    throw new HttpRequestError(400, "INVALID_JSON", "Request body must not be empty.");
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new HttpRequestError(400, "INVALID_JSON", "Request body is not valid JSON.");
  }
}

async function readRawBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += bufferChunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new HttpRequestError(413, "PAYLOAD_TOO_LARGE", "Request body exceeds 1 MB limit.");
    }
    chunks.push(bufferChunk);
  }

  return Buffer.concat(chunks).toString("utf-8");
}

function normalizePathname(rawPath: string): string {
  const withoutQuery = rawPath.split("?")[0] ?? "/";
  const trimmedTrailing = withoutQuery.replace(/\/+$/, "") || "/";
  if (trimmedTrailing === "/api") {
    return "/";
  }
  if (trimmedTrailing.startsWith("/api/")) {
    return trimmedTrailing.slice(4);
  }
  return trimmedTrailing;
}

function resolveMonitorRunCooldownSeconds(
  options: HttpRouterOptions,
  env: Readonly<Record<string, string | undefined>>
): number {
  if (options.monitorRunCooldownSeconds !== undefined) {
    return Math.max(0, options.monitorRunCooldownSeconds);
  }
  const raw = env.MONITOR_RUN_COOLDOWN_SECONDS;
  if (raw === undefined || raw.trim().length === 0) {
    return 10;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 10;
  }
  return parsed;
}

function resolveEnablePublicMonitorRun(
  options: HttpRouterOptions,
  env: Readonly<Record<string, string | undefined>>
): boolean {
  if (options.enablePublicMonitorRun !== undefined) {
    return options.enablePublicMonitorRun;
  }
  const raw = env.ENABLE_PUBLIC_MONITOR_RUN;
  if (raw === undefined || raw.trim().length === 0) {
    return true;
  }
  return raw.trim().toLowerCase() !== "false";
}

function resolveActiveDataMode(feedProvider: FeedProvider): DataMode {
  if (feedProvider instanceof RailKitFeedProvider && feedProvider.getAdapter().isEnabled()) {
    return "LIVE_RAILKIT";
  }
  if (feedProvider instanceof LiveFeedProvider) {
    return "LIVE";
  }
  return "DEMO_SIMULATED";
}

export function createHttpDispatcher(options: HttpRouterOptions = {}): {
  readonly container: BackendContainer;
  readonly dispatch: (input: DispatchHttpInput) => Promise<DispatchHttpOutput>;
} {
  const allowedOrigins = parseAllowedOrigins(options.corsOrigin);
  const includeVaryOrigin = !allowedOrigins.includes("*");
  const clock = options.clock ?? options.container?.clock ?? (() => new Date());
  const container = options.container ?? createBackendContainer(clock);
  const env = options.env ?? process.env;
  const monitorCooldownMs = resolveMonitorRunCooldownSeconds(options, env) * 1000;
  const enablePublicMonitorRun = resolveEnablePublicMonitorRun(options, env);
  let lastMonitorRunAtMs: number | null = null;
  let lastMonitorResult: MonitorRunResult | null = null;

  const dispatch = async (input: DispatchHttpInput): Promise<DispatchHttpOutput> => {
    const method = input.method.toUpperCase();
    const pathname = normalizePathname(input.path || "/");
    const allowOrigin = resolveAllowOrigin(input.origin, allowedOrigins);

    if (method === "OPTIONS") {
      return {
        statusCode: 204,
        headers: corsHeaders(allowOrigin, includeVaryOrigin, false),
        body: ""
      };
    }

    try {
      if (pathname === "/health") {
        if (method !== "GET") {
          return errorResponse(
            405,
            "METHOD_NOT_ALLOWED",
            "Use GET for /health.",
            allowOrigin,
            includeVaryOrigin
          );
        }
        return jsonResponse(
          200,
          createHealthStatus(clock(), resolveActiveDataMode(container.feedProvider)),
          allowOrigin,
          includeVaryOrigin
        );
      }

      if (pathname === "/scenarios") {
        if (method !== "GET") {
          return errorResponse(
            405,
            "METHOD_NOT_ALLOWED",
            "Use GET for /scenarios.",
            allowOrigin,
            includeVaryOrigin
          );
        }
        const nowIso = clock().toISOString();
        const body: ScenariosResponse = {
          scenarios: SCENARIO_PRESETS,
          dataSource: {
            mode: "DEMO_SIMULATED",
            label: "Simulated Rail Telemetry (Demo Fixture)",
            lastUpdateAt: nowIso,
            fetchedAt: nowIso,
            dataAgeMin: 0,
            isStale: false
          }
        };
        return jsonResponse(200, body, allowOrigin, includeVaryOrigin);
      }

      if (pathname === "/trips") {
        if (method === "GET") {
          const trips = await container.tripService.listActiveTrips();
          return jsonResponse(200, trips, allowOrigin, includeVaryOrigin);
        }
        if (method === "POST") {
          const payload = parseJsonPayload<CreateTripRequest>(input.rawBody);
          const created = await container.tripService.createTrip(payload);
          return jsonResponse(201, created, allowOrigin, includeVaryOrigin);
        }
        return errorResponse(
          405,
          "METHOD_NOT_ALLOWED",
          "Use GET or POST for /trips.",
          allowOrigin,
          includeVaryOrigin
        );
      }

      if (pathname === "/monitor/run") {
        if (!enablePublicMonitorRun) {
          return errorResponse(
            404,
            "NOT_FOUND",
            `Route ${method} ${pathname} not found.`,
            allowOrigin,
            includeVaryOrigin
          );
        }
        if (method !== "POST") {
          return errorResponse(
            405,
            "METHOD_NOT_ALLOWED",
            "Use POST for /monitor/run.",
            allowOrigin,
            includeVaryOrigin
          );
        }
        const nowMs = clock().getTime();
        if (
          monitorCooldownMs > 0 &&
          lastMonitorResult !== null &&
          lastMonitorRunAtMs !== null &&
          nowMs - lastMonitorRunAtMs < monitorCooldownMs
        ) {
          return jsonResponse(200, lastMonitorResult, allowOrigin, includeVaryOrigin);
        }
        const result = await container.monitorHandler.run();
        lastMonitorRunAtMs = nowMs;
        lastMonitorResult = result;
        return jsonResponse(200, result, allowOrigin, includeVaryOrigin);
      }

      const simulateMatch = /^\/trips\/([^/]+)\/simulate$/.exec(pathname);
      if (simulateMatch) {
        if (method !== "POST") {
          return errorResponse(
            405,
            "METHOD_NOT_ALLOWED",
            "Use POST for /trips/:tripId/simulate.",
            allowOrigin,
            includeVaryOrigin
          );
        }
        const tripId = decodeURIComponent(simulateMatch[1]!);
        const payload = parseJsonPayload<SimulateTripRequest>(input.rawBody);
        const simulated = await container.tripService.simulateTrip(tripId, payload);
        return jsonResponse(200, simulated, allowOrigin, includeVaryOrigin);
      }

      const tripByIdMatch = /^\/trips\/([^/]+)$/.exec(pathname);
      if (tripByIdMatch) {
        if (method !== "GET") {
          return errorResponse(
            405,
            "METHOD_NOT_ALLOWED",
            "Use GET for /trips/:tripId.",
            allowOrigin,
            includeVaryOrigin
          );
        }
        const tripId = decodeURIComponent(tripByIdMatch[1]!);
        const found = await container.tripService.getTrip(tripId);
        return jsonResponse(200, found, allowOrigin, includeVaryOrigin);
      }

      return errorResponse(
        404,
        "NOT_FOUND",
        `Route ${method} ${pathname} not found.`,
        allowOrigin,
        includeVaryOrigin
      );
    } catch (error) {
      if (error instanceof HttpRequestError) {
        return errorResponse(error.statusCode, error.code, error.message, allowOrigin, includeVaryOrigin);
      }
      if (error instanceof RiskValidationError) {
        return errorResponse(400, "INVALID_INPUT", error.message, allowOrigin, includeVaryOrigin);
      }
      if (error instanceof TripNotFoundError) {
        return errorResponse(404, "TRIP_NOT_FOUND", error.message, allowOrigin, includeVaryOrigin);
      }
      if (error instanceof TripConcurrencyError) {
        return errorResponse(
          409,
          "CONCURRENT_MODIFICATION",
          error.message,
          allowOrigin,
          includeVaryOrigin
        );
      }

      const message = error instanceof Error ? error.message : "Unexpected server error.";
      return errorResponse(500, "INTERNAL_ERROR", message, allowOrigin, includeVaryOrigin);
    }
  };

  return { container, dispatch };
}

export function createHttpHandler(options: HttpRouterOptions = {}): {
  readonly container: BackendContainer;
  readonly handleRequest: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
} {
  const { container, dispatch } = createHttpDispatcher(options);
  const allowedOrigins = parseAllowedOrigins(options.corsOrigin);
  const includeVaryOrigin = !allowedOrigins.includes("*");

  const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const rawOriginHeader = req.headers.origin;
    const origin = Array.isArray(rawOriginHeader) ? rawOriginHeader[0] : rawOriginHeader;
    const allowOrigin = resolveAllowOrigin(origin, allowedOrigins);
    try {
      const requestUrl = new URL(req.url ?? "/", "http://localhost");
      const method = (req.method ?? "GET").toUpperCase();
      const rawBody = method === "POST" ? await readRawBody(req) : undefined;
      const result = await dispatch({
        method,
        path: requestUrl.pathname,
        origin,
        rawBody
      });
      res.writeHead(result.statusCode, result.headers);
      res.end(result.body);
    } catch (error) {
      const output =
        error instanceof HttpRequestError
          ? errorResponse(error.statusCode, error.code, error.message, allowOrigin, includeVaryOrigin)
          : errorResponse(
              500,
              "INTERNAL_ERROR",
              error instanceof Error ? error.message : "Unexpected server error.",
              allowOrigin,
              includeVaryOrigin
            );
      res.writeHead(output.statusCode, output.headers);
      res.end(output.body);
    }
  };

  return { container, handleRequest };
}
