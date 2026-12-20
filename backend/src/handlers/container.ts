import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SNSClient } from "@aws-sdk/client-sns";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DEMO_TIMETABLE } from "../data/timetable.js";
import type { FeedProvider } from "../providers/feedProvider.js";
import { LiveFeedProvider, type LiveDelayFetcher } from "../providers/liveFeedProvider.js";
import { LocalNotificationAdapter } from "../providers/localNotificationAdapter.js";
import type { NotificationAdapter } from "../providers/notificationAdapter.js";
import { RailKitFeedProvider } from "../providers/railKitFeedProvider.js";
import { SimulatedFeedProvider } from "../providers/simulatedFeed.js";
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
  readonly liveFeedFetchDelay?: LiveDelayFetcher;
  readonly liveFeedLabel?: string;
}

function resolveFeedProvider(
  env: NodeJS.ProcessEnv,
  options: RuntimeContainerOptions,
  clock: () => Date
): FeedProvider {
  const rawFeedBackend = env.FEED_BACKEND?.trim().toLowerCase();
  const feedBackend = rawFeedBackend && rawFeedBackend.length > 0 ? rawFeedBackend : "simulated";
  if (feedBackend === "simulated") {
    return new SimulatedFeedProvider();
  }
  if (feedBackend === "live") {
    if (typeof options.liveFeedFetchDelay !== "function") {
      throw new Error(
        "FEED_BACKEND=live requires a liveFeedFetchDelay function to be injected via RuntimeContainerOptions."
      );
    }
    return new LiveFeedProvider({
      fetchDelay: options.liveFeedFetchDelay,
      ...(options.liveFeedLabel !== undefined ? { label: options.liveFeedLabel } : {})
    });
  }
  if (feedBackend === "railkit") {
    if (!env.RAILKIT_API_KEY?.trim()) {
      throw new Error(
        "FEED_BACKEND=railkit requires RAILKIT_API_KEY to be set. Leaving simulated mode as default."
      );
    }
    return new RailKitFeedProvider({ env, clock });
  }
  throw new Error(
    `Unsupported FEED_BACKEND '${rawFeedBackend}'. Expected 'simulated', 'live', or 'railkit'.`
  );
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
    const localContainer = createBackendContainer(clock);
    const rawFeedBackend = env.FEED_BACKEND?.trim().toLowerCase();
    const feedBackend = rawFeedBackend && rawFeedBackend.length > 0 ? rawFeedBackend : "simulated";
    if (feedBackend !== "simulated") {
      const feedProvider = resolveFeedProvider(env, options, clock);
      const tripService = new TripService({
        tripRepository: localContainer.tripRepository,
        alertRepository: localContainer.alertRepository,
        alertEngine: localContainer.alertEngine,
        feedProvider,
        timetable: DEMO_TIMETABLE,
        clock
      });
      const monitorHandler = new MonitorHandler({
        tripRepository: localContainer.tripRepository,
        tripService,
        clock
      });
      return {
        ...localContainer,
        feedProvider,
        tripService,
        monitorHandler
      };
    }
    return localContainer;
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

  const feedProvider = resolveFeedProvider(env, options, clock);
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
