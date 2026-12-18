import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SNSClient } from "@aws-sdk/client-sns";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DEMO_TIMETABLE } from "../data/timetable.js";
import { LocalNotificationAdapter } from "../providers/localNotificationAdapter.js";
import type { NotificationAdapter } from "../providers/notificationAdapter.js";
import { RailKitFeedProvider } from "../providers/railKitFeedProvider.js";
import { SnsNotificationAdapter } from "../providers/snsNotificationAdapter.js";
import { DynamoDbAlertRepository } from "../repositories/dynamoAlertRepository.js";
import { DynamoDbTripRepository } from "../repositories/dynamoTripRepository.js";
import { AlertEngine } from "../services/alertEngine.js";
import { TripService } from "../services/tripService.js";
import { createBackendContainer, type BackendContainer } from "./httpRouter.js";
import { MonitorHandler } from "./monitor.js";

export interface RuntimeContainerOptions {
  readonly env?: NodeJS.ProcessEnv;
  readonly clock?: () => Date;
  readonly dynamoClient?: Pick<DynamoDBDocumentClient, "send">;
  readonly snsClient?: Pick<SNSClient, "send">;
}

function isCloudModeRequired(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.AWS_LAMBDA_FUNCTION_NAME ||
      env.STORAGE_BACKEND === "dynamodb" ||
      env.TRIPS_TABLE_NAME ||
      env.ALERTS_TABLE_NAME
  );
}

function requireNonEmptyEnv(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(
      `Missing required AWS environment variable '${key}'. Deployed Lambda execution will never fall back to in-memory repositories.`
    );
  }
  return value;
}

/**
 * Selects DynamoDB + SNS adapters in AWS environments (failing closed if env vars are missing)
 * while preserving credential-free in-memory adapters for local development and tests.
 */
export function createRuntimeContainer(
  options: RuntimeContainerOptions = {}
): BackendContainer {
  const env = options.env ?? process.env;
  const clock = options.clock ?? (() => new Date());

  if (!isCloudModeRequired(env)) {
    return createBackendContainer(clock);
  }

  const tripsTableName = requireNonEmptyEnv(env, "TRIPS_TABLE_NAME");
  const alertsTableName = requireNonEmptyEnv(env, "ALERTS_TABLE_NAME");
  const region = env.AWS_REGION?.trim() || "ap-south-1";

  const dynamoClient =
    options.dynamoClient ??
    DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
      marshallOptions: {
        removeUndefinedValues: true
      }
    });

  const tripRepository = new DynamoDbTripRepository({
    tableName: tripsTableName,
    client: dynamoClient
  });
  const alertRepository = new DynamoDbAlertRepository({
    tableName: alertsTableName,
    client: dynamoClient
  });

  const notificationMode =
    env.NOTIFICATION_BACKEND?.trim().toLowerCase() ??
    (env.ALERTS_TOPIC_ARN || env.AWS_LAMBDA_FUNCTION_NAME ? "sns" : "local");

  let notificationAdapter: NotificationAdapter;
  if (notificationMode === "sns") {
    const topicArn = requireNonEmptyEnv(env, "ALERTS_TOPIC_ARN");
    const snsClient = options.snsClient ?? new SNSClient({ region });
    notificationAdapter = new SnsNotificationAdapter({
      topicArn,
      client: snsClient
    });
  } else {
    notificationAdapter = new LocalNotificationAdapter();
  }

  const feedProvider = new RailKitFeedProvider({ env, clock });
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
