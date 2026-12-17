import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  ApiErrorResponse,
  CreateTripRequest,
  ScenariosResponse,
  SimulateTripRequest
} from "@fog-mode/shared";
import { RiskValidationError } from "../core/riskEngine.js";
import { SCENARIO_PRESETS } from "../data/scenarios.js";
import { DEMO_TIMETABLE } from "../data/timetable.js";
import { createHealthStatus } from "../index.js";
import { LocalNotificationAdapter } from "../providers/localNotificationAdapter.js";
import { SimulatedFeedProvider } from "../providers/simulatedFeed.js";
import { InMemoryAlertRepository } from "../repositories/inMemoryAlertRepository.js";
import { InMemoryTripRepository } from "../repositories/inMemoryTripRepository.js";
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
  readonly tripRepository: InMemoryTripRepository;
  readonly alertRepository: InMemoryAlertRepository;
  readonly feedProvider: SimulatedFeedProvider;
  readonly notificationAdapter: LocalNotificationAdapter;
  readonly alertEngine: AlertEngine;
  readonly tripService: TripService;
  readonly monitorHandler: MonitorHandler;
  readonly clock: () => Date;
}

export interface HttpRouterOptions {
  readonly corsOrigin?: string;
  readonly clock?: () => Date;
  readonly container?: BackendContainer;
}

export function createBackendContainer(clock: () => Date = () => new Date()): BackendContainer {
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

function sendJson(
  res: ServerResponse,
  statusCode: number,
  body: unknown,
  corsOrigin: string
): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": corsOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(payload);
}

function sendError(
  res: ServerResponse,
  statusCode: number,
  code: string,
  message: string,
  corsOrigin: string
): void {
  const errorBody: ApiErrorResponse = {
    error: { code, message }
  };
  sendJson(res, statusCode, errorBody, corsOrigin);
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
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

  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (raw.length === 0) {
    throw new HttpRequestError(400, "INVALID_JSON", "Request body must not be empty.");
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new HttpRequestError(400, "INVALID_JSON", "Request body is not valid JSON.");
  }
}

export function createHttpHandler(options: HttpRouterOptions = {}): {
  readonly container: BackendContainer;
  readonly handleRequest: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
} {
  const corsOrigin = options.corsOrigin ?? "*";
  const clock = options.clock ?? options.container?.clock ?? (() => new Date());
  const container = options.container ?? createBackendContainer(clock);

  const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const method = (req.method ?? "GET").toUpperCase();
    const requestUrl = new URL(req.url ?? "/", "http://localhost");
    const pathname = requestUrl.pathname.replace(/\/+$/, "") || "/";

    if (method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": corsOrigin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      res.end();
      return;
    }

    try {
      if (pathname === "/health") {
        if (method !== "GET") {
          sendError(res, 405, "METHOD_NOT_ALLOWED", "Use GET for /health.", corsOrigin);
          return;
        }
        sendJson(res, 200, createHealthStatus(clock()), corsOrigin);
        return;
      }

      if (pathname === "/scenarios") {
        if (method !== "GET") {
          sendError(res, 405, "METHOD_NOT_ALLOWED", "Use GET for /scenarios.", corsOrigin);
          return;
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
        sendJson(res, 200, body, corsOrigin);
        return;
      }

      if (pathname === "/trips") {
        if (method === "GET") {
          const trips = await container.tripService.listActiveTrips();
          sendJson(res, 200, trips, corsOrigin);
          return;
        }
        if (method === "POST") {
          const payload = await readJsonBody<CreateTripRequest>(req);
          const created = await container.tripService.createTrip(payload);
          sendJson(res, 201, created, corsOrigin);
          return;
        }
        sendError(res, 405, "METHOD_NOT_ALLOWED", "Use GET or POST for /trips.", corsOrigin);
        return;
      }

      if (pathname === "/monitor/run") {
        if (method !== "POST") {
          sendError(res, 405, "METHOD_NOT_ALLOWED", "Use POST for /monitor/run.", corsOrigin);
          return;
        }
        const result = await container.monitorHandler.run();
        sendJson(res, 200, result, corsOrigin);
        return;
      }

      const simulateMatch = /^\/trips\/([^/]+)\/simulate$/.exec(pathname);
      if (simulateMatch) {
        if (method !== "POST") {
          sendError(
            res,
            405,
            "METHOD_NOT_ALLOWED",
            "Use POST for /trips/:tripId/simulate.",
            corsOrigin
          );
          return;
        }
        const tripId = decodeURIComponent(simulateMatch[1]!);
        const payload = await readJsonBody<SimulateTripRequest>(req);
        const simulated = await container.tripService.simulateTrip(tripId, payload);
        sendJson(res, 200, simulated, corsOrigin);
        return;
      }

      const tripByIdMatch = /^\/trips\/([^/]+)$/.exec(pathname);
      if (tripByIdMatch) {
        if (method !== "GET") {
          sendError(res, 405, "METHOD_NOT_ALLOWED", "Use GET for /trips/:tripId.", corsOrigin);
          return;
        }
        const tripId = decodeURIComponent(tripByIdMatch[1]!);
        const found = await container.tripService.getTrip(tripId);
        sendJson(res, 200, found, corsOrigin);
        return;
      }

      sendError(res, 404, "NOT_FOUND", `Route ${method} ${pathname} not found.`, corsOrigin);
    } catch (error) {
      if (error instanceof HttpRequestError) {
        sendError(res, error.statusCode, error.code, error.message, corsOrigin);
        return;
      }
      if (error instanceof RiskValidationError) {
        sendError(res, 400, "INVALID_INPUT", error.message, corsOrigin);
        return;
      }
      if (error instanceof TripNotFoundError) {
        sendError(res, 404, "TRIP_NOT_FOUND", error.message, corsOrigin);
        return;
      }

      const message = error instanceof Error ? error.message : "Unexpected server error.";
      sendError(res, 500, "INTERNAL_ERROR", message, corsOrigin);
    }
  };

  return { container, handleRequest };
}
