import { describe, expect, it, vi } from "vitest";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2, ScheduledEvent } from "aws-lambda";
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";
import { PublishCommand } from "@aws-sdk/client-sns";
import type { AlertEventRecord, JourneyInput, TripRecord } from "@fog-mode/shared";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { DEMO_TIMETABLE } from "../src/data/timetable.js";
import { createApiGatewayHandler } from "../src/handlers/apiLambda.js";
import { createRuntimeContainer } from "../src/handlers/container.js";
import { createHttpDispatcher } from "../src/handlers/httpRouter.js";
import { MonitorHandler } from "../src/handlers/monitor.js";
import { createScheduledMonitorLambda } from "../src/handlers/monitorLambda.js";
import { LocalNotificationAdapter } from "../src/providers/localNotificationAdapter.js";
import { SimulatedFeedProvider } from "../src/providers/simulatedFeed.js";
import { SnsNotificationAdapter } from "../src/providers/snsNotificationAdapter.js";
import { DynamoDbAlertRepository } from "../src/repositories/dynamoAlertRepository.js";
import { DynamoDbTripRepository } from "../src/repositories/dynamoTripRepository.js";
import { InMemoryAlertRepository } from "../src/repositories/inMemoryAlertRepository.js";
import { InMemoryTripRepository } from "../src/repositories/inMemoryTripRepository.js";
import { TripConcurrencyError } from "../src/repositories/tripRepository.js";
import { AlertEngine } from "../src/services/alertEngine.js";
import { TripService } from "../src/services/tripService.js";

const SAMPLE_JOURNEY: JourneyInput = SCENARIO_PRESETS[0]!.journey;

function makeSampleTrip(overrides: Partial<TripRecord> = {}): TripRecord {
  return {
    tripId: "trp_aws_1",
    journey: SAMPLE_JOURNEY,
    scenarioId: "clear-morning",
    alertEmail: "ops@fogmode.demo",
    currentDelayMin: 2,
    active: true,
    stateEpoch: 0,
    assessment: {
      state: "SAFE",
      summary: "Connection is SAFE (+9 min worst-case slack).",
      margins: {
        platformRelation: "same",
        platformBufferMin: 3,
        userBufferMin: 4,
        transferNeededMin: 7,
        predictedArrival1: "2026-12-17T08:32:00.000Z",
        dataAgeMin: 1,
        uncertaintyMin: 2,
        slackMin: 11,
        bestCaseSlackMin: 13,
        worstCaseSlackMin: 9
      },
      reasons: [],
      nextFeasibleService: null,
      dataSource: {
        mode: "DEMO_SIMULATED",
        label: "Simulated Rail Telemetry (Demo Fixture)",
        lastUpdateAt: "2026-12-17T08:14:00.000Z",
        fetchedAt: "2026-12-17T08:15:00.000Z",
        dataAgeMin: 1,
        isStale: false
      }
    },
    createdAt: "2026-12-17T08:15:00.000Z",
    updatedAt: "2026-12-17T08:15:00.000Z",
    ...overrides
  };
}

function makeSampleAlert(overrides: Partial<AlertEventRecord> = {}): AlertEventRecord {
  return {
    alertId: "alt_aws_1",
    tripId: "trp_aws_1",
    idempotencyKey: "trip:trp_aws_1:epoch:0:SAFE->AT_RISK",
    previousState: "SAFE",
    currentState: "AT_RISK",
    transitionType: "ESCALATION_TO_AT_RISK",
    summary: "[DEMO_SIMULATED] SAFE -> AT_RISK",
    notificationStatus: "RECORDED_LOCAL",
    notificationDetail: "Initial write",
    dataSourceMode: "DEMO_SIMULATED",
    createdAt: "2026-12-17T08:16:00.000Z",
    ...overrides
  };
}

describe("Milestone 6 AWS adapters and Lambda handlers", () => {
  it("enforces stateEpoch and updatedAt optimistic concurrency in DynamoDbTripRepository", async () => {
    const trip = makeSampleTrip({ stateEpoch: 1 });
    const send = vi.fn(async (command: unknown) => {
      if (command instanceof PutCommand) {
        const expr = command.input.ConditionExpression ?? "";
        if (expr.includes("stateEpoch = :expectedStateEpoch")) {
          const err = new Error("Condition failed");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        return {};
      }
      if (command instanceof GetCommand) {
        return { Item: { ...trip, activePartition: "ACTIVE" } };
      }
      if (command instanceof QueryCommand) {
        return { Items: [{ ...trip, activePartition: "ACTIVE" }] };
      }
      return {};
    });

    const repo = new DynamoDbTripRepository({
      tableName: "fog-mode-dev-trips",
      client: { send }
    });

    await repo.create(trip);
    const loaded = await repo.getById(trip.tripId);
    expect(loaded).toEqual(trip);
    expect((loaded as unknown as Record<string, unknown>).activePartition).toBeUndefined();

    const activeList = await repo.listActive();
    expect(activeList).toHaveLength(1);
    expect(send.mock.calls.some((call) => call[0] instanceof QueryCommand)).toBe(true);

    await expect(
      repo.save(
        { ...trip, stateEpoch: 2 },
        { expectedStateEpoch: 1, expectedUpdatedAt: trip.updatedAt }
      )
    ).rejects.toBeInstanceOf(TripConcurrencyError);
  });

  it("enforces conditional attribute_not_exists idempotency in DynamoDbAlertRepository", async () => {
    const alert = makeSampleAlert();
    let stored: AlertEventRecord | undefined;

    const send = vi.fn(async (command: unknown) => {
      if (command instanceof PutCommand) {
        if (stored) {
          const err = new Error("Duplicate key");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        stored = command.input.Item as AlertEventRecord;
        return {};
      }
      if (command instanceof GetCommand) {
        return { Item: stored };
      }
      if (command instanceof UpdateCommand) {
        stored = {
          ...stored!,
          notificationStatus: command.input.ExpressionAttributeValues?.[":status"],
          notificationDetail: command.input.ExpressionAttributeValues?.[":detail"]
        };
        return { Attributes: stored };
      }
      if (command instanceof QueryCommand) {
        return { Items: stored ? [stored] : [] };
      }
      return {};
    });

    const repo = new DynamoDbAlertRepository({
      tableName: "fog-mode-dev-alerts",
      client: { send }
    });

    const first = await repo.recordTransitionIfNew(alert);
    expect(first.recorded).toBe(true);

    const duplicate = await repo.recordTransitionIfNew({
      ...alert,
      alertId: "alt_duplicate_attempt"
    });
    expect(duplicate.recorded).toBe(false);
    expect(duplicate.record.alertId).toBe("alt_aws_1");

    const updated = await repo.updateDispatchStatus(
      alert.idempotencyKey,
      "PUBLISHED_SNS",
      "Published to SNS"
    );
    expect(updated?.notificationStatus).toBe("PUBLISHED_SNS");

    const listed = await repo.listByTripId(alert.tripId);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.notificationStatus).toBe("PUBLISHED_SNS");

    await expect(repo.listAll()).rejects.toThrow(/avoid full-table Scan/i);
  });

  it("publishes DEMO_SIMULATED alerts via SnsNotificationAdapter and degrades safely on SNS errors", async () => {
    const okSend = vi.fn(async (_cmd: unknown) => ({ MessageId: "msg-12345" }));
    const adapter = new SnsNotificationAdapter({
      topicArn: "arn:aws:sns:ap-south-1:123456789012:fog-mode-dev-alerts",
      client: { send: okSend }
    });

    const alert = makeSampleAlert();
    const okResult = await adapter.dispatch({
      alert,
      recipientEmail: "ops@fogmode.demo"
    });

    expect(okResult.status).toBe("PUBLISHED_SNS");
    expect(okResult.detail).toContain("msg-12345");
    expect(okResult.detail).toContain("DEMO_SIMULATED");
    const cmd = okSend.mock.calls[0]?.[0] as PublishCommand;
    expect(cmd).toBeInstanceOf(PublishCommand);
    expect(cmd.input.Subject).toContain("[DEMO_SIMULATED]");
    expect(cmd.input.Message).toContain("DEMO_SIMULATED");

    const failingAdapter = new SnsNotificationAdapter({
      topicArn: "arn:aws:sns:ap-south-1:123456789012:fog-mode-dev-alerts",
      client: {
        send: vi.fn(async () => {
          throw new Error("SNS throttled");
        })
      }
    });
    const failResult = await failingAdapter.dispatch({ alert });
    expect(failResult.status).toBe("FAILED_SNS");
    expect(failResult.detail).toContain("SNS throttled");
  });

  it("preserves simulated delay and telemetry age across cold stateless MonitorLambda containers", async () => {
    const tripRepo = new InMemoryTripRepository();
    const alertRepo = new InMemoryAlertRepository();
    const notif = new LocalNotificationAdapter();
    const alertEngine = new AlertEngine(alertRepo, notif);
    const clock = () => new Date("2026-12-17T08:15:00Z");

    // Instance 1 (API Lambda): create clear-morning trip and simulate +22m delay -> MISSED
    const apiService = new TripService({
      tripRepository: tripRepo,
      alertRepository: alertRepo,
      alertEngine,
      feedProvider: new SimulatedFeedProvider(),
      timetable: DEMO_TIMETABLE,
      clock
    });

    const created = await apiService.createTrip({
      journey: SAMPLE_JOURNEY,
      scenarioId: "clear-morning",
      now: "2026-12-17T08:15:00Z",
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });
    await apiService.simulateTrip(created.trip.tripId, {
      delayMin: 22,
      feedAgeMin: 1,
      now: "2026-12-17T08:15:00Z"
    });

    // Instance 2 (cold Monitor Lambda with fresh empty SimulatedFeedProvider!)
    const coldMonitorService = new TripService({
      tripRepository: tripRepo,
      alertRepository: alertRepo,
      alertEngine,
      feedProvider: new SimulatedFeedProvider(),
      timetable: DEMO_TIMETABLE,
      clock: () => new Date("2026-12-17T08:16:00Z")
    });
    const coldMonitor = new MonitorHandler({
      tripRepository: tripRepo,
      tripService: coldMonitorService,
      clock: () => new Date("2026-12-17T08:16:00Z")
    });

    const result = await coldMonitor.run();
    expect(result.evaluatedCount).toBe(1);
    expect(result.transitionsDetected).toBe(0);

    const after = await coldMonitorService.getTrip(created.trip.tripId);
    expect(after.trip.currentDelayMin).toBe(22);
    expect(after.trip.assessment.state).toBe("MISSED");
  });

  it("enforces fail-closed cloud env configuration in createRuntimeContainer", () => {
    const localContainer = createRuntimeContainer({ env: {} });
    expect(localContainer.tripRepository).toBeInstanceOf(InMemoryTripRepository);

    expect(() =>
      createRuntimeContainer({
        env: { AWS_LAMBDA_FUNCTION_NAME: "fog-mode-dev-api" }
      })
    ).toThrow(/TRIPS_TABLE_NAME/);

    const cloudContainer = createRuntimeContainer({
      env: {
        AWS_LAMBDA_FUNCTION_NAME: "fog-mode-dev-api",
        AWS_REGION: "ap-south-1",
        TRIPS_TABLE_NAME: "fog-mode-dev-trips",
        ALERTS_TABLE_NAME: "fog-mode-dev-alerts",
        ALERTS_TOPIC_ARN: "arn:aws:sns:ap-south-1:123456789012:fog-mode-dev-alerts"
      },
      dynamoClient: { send: vi.fn(async () => ({})) },
      snsClient: { send: vi.fn(async () => ({ MessageId: "m-1" })) }
    });
    expect(cloudContainer.tripRepository).toBeInstanceOf(DynamoDbTripRepository);
    expect(cloudContainer.alertRepository).toBeInstanceOf(DynamoDbAlertRepository);
    expect(cloudContainer.notificationAdapter).toBeInstanceOf(SnsNotificationAdapter);
  });

  it("routes API Gateway HTTP API v2 events, multi-origin CORS allowlist, concurrency 409, and EventBridge monitor events", async () => {
    const baseContainer = createRuntimeContainer({
      env: {},
      clock: () => new Date("2026-12-17T08:16:00Z")
    });
    const { dispatch } = createHttpDispatcher({
      container: baseContainer,
      corsOrigin: "https://example.amplifyapp.com,http://localhost:5173"
    });
    const apiHandler = createApiGatewayHandler(dispatch);
    const monitorHandler = createScheduledMonitorLambda(baseContainer.monitorHandler);

    const makeEvent = (
      method: string,
      rawPath: string,
      body?: unknown,
      originHeader?: string
    ): APIGatewayProxyEventV2 => ({
      version: "2.0",
      routeKey: `${method} ${rawPath}`,
      rawPath,
      rawQueryString: "",
      headers: {
        "content-type": "application/json",
        ...(originHeader !== undefined ? { origin: originHeader } : {})
      },
      requestContext: {
        accountId: "123456789012",
        apiId: "demoapi",
        domainName: "demo.execute-api.ap-south-1.amazonaws.com",
        domainPrefix: "demo",
        http: {
          method,
          path: rawPath,
          protocol: "HTTP/1.1",
          sourceIp: "127.0.0.1",
          userAgent: "vitest"
        },
        requestId: "req-1",
        routeKey: `${method} ${rawPath}`,
        stage: "$default",
        time: "17/Dec/2026:08:15:00 +0000",
        timeEpoch: 1797495300000
      },
      isBase64Encoded: false,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });

    const healthRes = (await apiHandler(
      makeEvent("GET", "/health", undefined, "https://example.amplifyapp.com")
    )) as APIGatewayProxyStructuredResultV2;
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.headers?.["Access-Control-Allow-Origin"]).toBe("https://example.amplifyapp.com");
    expect(healthRes.headers?.Vary).toBe("Origin");

    const localOriginRes = (await apiHandler(
      makeEvent("GET", "/health", undefined, "http://localhost:5173")
    )) as APIGatewayProxyStructuredResultV2;
    expect(localOriginRes.headers?.["Access-Control-Allow-Origin"]).toBe("http://localhost:5173");

    const blockedOriginRes = (await apiHandler(
      makeEvent("GET", "/health", undefined, "https://evil.example")
    )) as APIGatewayProxyStructuredResultV2;
    expect(blockedOriginRes.headers?.["Access-Control-Allow-Origin"]).toBeUndefined();
    expect(blockedOriginRes.headers?.Vary).toBe("Origin");

    const createRes = (await apiHandler(
      makeEvent("POST", "/trips", {
        journey: SAMPLE_JOURNEY,
        scenarioId: "clear-morning",
        now: "2026-12-17T08:15:00Z",
        lastUpdateAt: "2026-12-17T08:14:00Z"
      })
    )) as APIGatewayProxyStructuredResultV2;
    expect(createRes.statusCode).toBe(201);

    const monitorResult = await monitorHandler({} as ScheduledEvent);
    expect(monitorResult.evaluatedCount).toBe(1);
    expect(monitorResult.dataSource.mode).toBe("DEMO_SIMULATED");

    // Verify 409 CONCURRENT_MODIFICATION mapping when TripConcurrencyError is thrown
    const conflictDispatcher = createHttpDispatcher({
      container: {
        ...baseContainer,
        tripService: {
          ...baseContainer.tripService,
          simulateTrip: async () => {
            throw new TripConcurrencyError("trp_race", 1);
          }
        } as unknown as TripService
      }
    });
    const conflictApi = createApiGatewayHandler(conflictDispatcher.dispatch);
    const conflictRes = (await conflictApi(
      makeEvent("POST", "/trips/trp_race/simulate", { delayMin: 10 })
    )) as APIGatewayProxyStructuredResultV2;
    expect(conflictRes.statusCode).toBe(409);
    expect(JSON.parse(conflictRes.body!)).toMatchObject({
      error: { code: "CONCURRENT_MODIFICATION" }
    });
  });

  it("archives expired demo trips cleanly without false stale alerts while keeping eligible active trips monitored", async () => {
    let clockTime = "2026-12-18T12:00:00Z";
    const container = createRuntimeContainer({
      env: {},
      clock: () => new Date(clockTime)
    });

    // 1. Create an expired 2026-12-17 trip (leg2 departure 2026-12-17T08:50:00Z)
    const expiredRes = await container.tripService.createTrip({
      journey: SAMPLE_JOURNEY,
      scenarioId: "clear-morning",
      now: "2026-12-17T08:15:00Z",
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });

    // 2. Create an active future 2026-12-18 trip (leg2 departure 2026-12-18T13:00:00Z)
    const eligibleRes = await container.tripService.createTrip({
      journey: {
        userBufferMin: 4,
        leg1: {
          ...SAMPLE_JOURNEY.leg1,
          scheduledTime: "2026-12-18T12:30:00Z"
        },
        leg2: {
          ...SAMPLE_JOURNEY.leg2,
          scheduledTime: "2026-12-18T13:00:00Z"
        }
      },
      now: "2026-12-18T12:00:00Z",
      lastUpdateAt: "2026-12-18T11:58:00Z"
    });

    // Run MonitorHandler at 2026-12-18T12:00:00Z:
    // Expired 2026-12-17 trip must be archived with zero alerts; active 2026-12-18 trip evaluated cleanly.
    const result = await container.monitorHandler.run();
    expect(result.evaluatedCount).toBe(1);
    expect(result.transitionsDetected).toBe(0);
    expect(result.alertsRecorded).toBe(0);
    expect(result.dataSource.mode).toBe("DEMO_SIMULATED");

    const storedExpired = await container.tripService.getTrip(expiredRes.trip.tripId);
    expect(storedExpired.trip.active).toBe(false);
    expect(storedExpired.alerts).toHaveLength(0);

    const activeTrips = await container.tripRepository.listActive();
    expect(activeTrips.map((t) => t.tripId)).toEqual([eligibleRes.trip.tripId]);
  });

  it("persists the simulation override on TripRecord after createTrip and simulateTrip", async () => {
    const container = createRuntimeContainer({
      env: {},
      clock: () => new Date("2026-12-17T08:15:00Z")
    });

    const created = await container.tripService.createTrip({
      journey: SAMPLE_JOURNEY,
      scenarioId: "clear-morning",
      now: "2026-12-17T08:15:00Z",
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });
    expect(created.trip.simulation).toEqual({
      delayMin: SAMPLE_JOURNEY.leg1.estimatedDelayMin,
      lastUpdateAt: "2026-12-17T08:14:00.000Z",
      leg2DelayMin: SAMPLE_JOURNEY.leg2.estimatedDelayMin,
      recordedAt: "2026-12-17T08:15:00.000Z"
    });

    const simulated = await container.tripService.simulateTrip(created.trip.tripId, {
      delayMin: 18,
      feedAgeMin: 12,
      now: "2026-12-17T08:20:00Z"
    });
    expect(simulated.trip.simulation).toEqual({
      delayMin: 18,
      lastUpdateAt: "2026-12-17T08:08:00.000Z",
      leg2DelayMin: SAMPLE_JOURNEY.leg2.estimatedDelayMin,
      recordedAt: "2026-12-17T08:20:00.000Z"
    });

    const persisted = await container.tripRepository.getById(created.trip.tripId);
    expect(persisted?.simulation).toEqual({
      delayMin: 18,
      lastUpdateAt: "2026-12-17T08:08:00.000Z",
      leg2DelayMin: SAMPLE_JOURNEY.leg2.estimatedDelayMin,
      recordedAt: "2026-12-17T08:20:00.000Z"
    });
  });

  it("rehydrates warm monitor container on recordedAt even when a newer stale simulation has an older lastUpdateAt", async () => {
    const apiContainer = createRuntimeContainer({
      env: {},
      clock: () => new Date("2026-12-17T08:15:00Z")
    });

    const created = await apiContainer.tripService.createTrip({
      journey: SAMPLE_JOURNEY,
      scenarioId: "clear-morning",
      now: "2026-12-17T08:15:00Z",
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });
    const tripId = created.trip.tripId;

    // Warm monitor container caches the earlier FRESH override (1 min old, recordedAt 08:15Z).
    const monitorFeed = new SimulatedFeedProvider();
    monitorFeed.setTripSimulation(tripId, {
      delayMin: 2,
      lastUpdateAt: "2026-12-17T08:14:00.000Z",
      leg2DelayMin: SAMPLE_JOURNEY.leg2.estimatedDelayMin,
      recordedAt: "2026-12-17T08:15:00.000Z"
    });

    // API Lambda later persists a STALE simulation (feedAgeMin 24 -> older lastUpdateAt 07:56Z,
    // but newer recordedAt 08:20Z).
    const updated = await apiContainer.tripService.simulateTrip(tripId, {
      delayMin: 6,
      feedAgeMin: 24,
      now: "2026-12-17T08:20:00Z"
    });
    expect(updated.trip.assessment.dataSource.isStale).toBe(true);

    const warmMonitorService = new TripService({
      tripRepository: apiContainer.tripRepository,
      alertRepository: apiContainer.alertRepository,
      alertEngine: apiContainer.alertEngine,
      feedProvider: monitorFeed,
      timetable: DEMO_TIMETABLE,
      clock: () => new Date("2026-12-17T08:21:00Z")
    });

    const persistedLatest = await apiContainer.tripRepository.getById(tripId);
    expect(persistedLatest).not.toBeNull();

    const outcome = await warmMonitorService.evaluateExistingTrip(
      persistedLatest!,
      "2026-12-17T08:21:00Z"
    );
    expect(outcome.trip.currentDelayMin).toBe(6);
    expect(outcome.trip.assessment.dataSource.isStale).toBe(true);
    expect(monitorFeed.getTripSimulation(tripId)).toEqual({
      delayMin: 6,
      lastUpdateAt: "2026-12-17T07:56:00.000Z",
      leg2DelayMin: SAMPLE_JOURNEY.leg2.estimatedDelayMin,
      recordedAt: "2026-12-17T08:20:00.000Z"
    });
  });

  it("tags SNS alerts with LIVE mode instead of DEMO_SIMULATED when alert.dataSourceMode is LIVE", async () => {
    const sent: Array<unknown> = [];
    const adapter = new SnsNotificationAdapter({
      topicArn: "arn:aws:sns:ap-south-1:123456789012:fog-mode-dev-alerts",
      client: {
        send: vi.fn(async (cmd) => {
          sent.push(cmd);
          return { MessageId: "msg-live-1" };
        })
      }
    });

    const result = await adapter.dispatch({
      alert: {
        alertId: "alt_live",
        tripId: "trp_live",
        idempotencyKey: "trip:trp_live:epoch:0:SAFE->AT_RISK",
        previousState: "SAFE",
        currentState: "AT_RISK",
        transitionType: "ESCALATION_TO_AT_RISK",
        summary: "[LIVE] Margin dropped",
        notificationStatus: "RECORDED_LOCAL",
        notificationDetail: "pending",
        dataSourceMode: "LIVE",
        createdAt: "2026-12-17T08:16:00.000Z"
      },
      recipientEmail: "ops@example.com"
    });

    expect(result.status).toBe("PUBLISHED_SNS");
    expect(result.detail).toContain("[LIVE]");
    const publishInput = (sent[0] as { input: { Subject: string; Message: string; MessageAttributes: { dataSourceMode: { StringValue: string } } } }).input;
    expect(publishInput.Subject).toContain("[LIVE]");
    expect(publishInput.Subject).not.toContain("DEMO_SIMULATED");
    expect(publishInput.Message).not.toContain("DEMO_SIMULATED");
    expect(publishInput.MessageAttributes.dataSourceMode.StringValue).toBe("LIVE");
  });
});
