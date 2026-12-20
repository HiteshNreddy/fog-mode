import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  type DynamoDBDocumentClient
} from "@aws-sdk/lib-dynamodb";
import type { AlertEventRecord, NotificationStatus } from "@fog-mode/shared";
import type { AlertRepository, RecordAlertResult } from "./alertRepository.js";

const TRIP_ALERTS_INDEX_NAME = "TripAlertsByTripIndex";

function isConditionalCheckFailed(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: string }).name === "ConditionalCheckFailedException"
  );
}

export interface DynamoDbAlertRepositoryOptions {
  readonly tableName: string;
  readonly client: Pick<DynamoDBDocumentClient, "send">;
  readonly tripIndexName?: string;
}

/**
 * DynamoDB adapter for AlertRepository.
 * Enforces distributed transition deduplication atomically via conditional `PutItem`
 * (`ConditionExpression: "attribute_not_exists(idempotencyKey)"`), and reads
 * trip alert history via `TripAlertsByTripIndex` Query without full-table scans.
 */
export class DynamoDbAlertRepository implements AlertRepository {
  private readonly tableName: string;
  private readonly client: Pick<DynamoDBDocumentClient, "send">;
  private readonly tripIndexName: string;

  constructor(options: DynamoDbAlertRepositoryOptions) {
    if (!options.tableName || options.tableName.trim().length === 0) {
      throw new Error("DynamoDbAlertRepository requires a non-empty tableName.");
    }
    this.tableName = options.tableName;
    this.client = options.client;
    this.tripIndexName = options.tripIndexName ?? TRIP_ALERTS_INDEX_NAME;
  }

  async recordTransitionIfNew(record: AlertEventRecord): Promise<RecordAlertResult> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: record,
          ConditionExpression: "attribute_not_exists(idempotencyKey)"
        })
      );
      return {
        recorded: true,
        record
      };
    } catch (error) {
      if (!isConditionalCheckFailed(error)) {
        throw error;
      }

      const existingResult = await this.client.send(
        new GetCommand({
          TableName: this.tableName,
          Key: { idempotencyKey: record.idempotencyKey }
        })
      );
      const existing = existingResult.Item as AlertEventRecord | undefined;
      return {
        recorded: false,
        record: existing ?? record
      };
    }
  }

  async updateDispatchStatus(
    idempotencyKey: string,
    notificationStatus: NotificationStatus,
    notificationDetail: string
  ): Promise<AlertEventRecord | null> {
    try {
      const updated = await this.client.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { idempotencyKey },
          ConditionExpression: "attribute_exists(idempotencyKey)",
          UpdateExpression:
            "SET notificationStatus = :status, notificationDetail = :detail, dispatched = :dispatched",
          ExpressionAttributeValues: {
            ":status": notificationStatus,
            ":detail": notificationDetail,
            ":dispatched": true
          },
          ReturnValues: "ALL_NEW"
        })
      );
      return (updated.Attributes as AlertEventRecord | undefined) ?? null;
    } catch (error) {
      if (isConditionalCheckFailed(error)) {
        return null;
      }
      throw error;
    }
  }

  async listByTripId(tripId: string): Promise<readonly AlertEventRecord[]> {
    const events: AlertEventRecord[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;

    do {
      const result = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: this.tripIndexName,
          KeyConditionExpression: "tripId = :tripId",
          ExpressionAttributeValues: {
            ":tripId": tripId
          },
          ScanIndexForward: true,
          ...(exclusiveStartKey !== undefined ? { ExclusiveStartKey: exclusiveStartKey } : {})
        })
      );

      events.push(...((result.Items ?? []) as AlertEventRecord[]));
      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey !== undefined);

    return events;
  }

  async listAll(): Promise<readonly AlertEventRecord[]> {
    throw new Error(
      "DynamoDbAlertRepository.listAll is intentionally unsupported to avoid full-table Scan; query by tripId via listByTripId."
    );
  }
}
