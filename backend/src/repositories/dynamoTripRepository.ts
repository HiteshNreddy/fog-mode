import {
  GetCommand,
  PutCommand,
  QueryCommand,
  type DynamoDBDocumentClient
} from "@aws-sdk/lib-dynamodb";
import type { TripRecord } from "@fog-mode/shared";
import {
  TripConcurrencyError,
  type SaveTripOptions,
  type TripRepository
} from "./tripRepository.js";

const ACTIVE_TRIPS_INDEX_NAME = "ActiveTripsIndex";
const ACTIVE_PARTITION_VALUE = "ACTIVE";

type StoredTripItem = TripRecord & {
  readonly activePartition?: string;
};

function toStoredItem(trip: TripRecord): StoredTripItem {
  if (trip.active) {
    return {
      ...trip,
      activePartition: ACTIVE_PARTITION_VALUE
    };
  }
  return { ...trip };
}

function fromStoredItem(item: StoredTripItem): TripRecord {
  const { activePartition: _ignored, ...trip } = item;
  return trip;
}

function isConditionalCheckFailed(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: string }).name === "ConditionalCheckFailedException"
  );
}

export interface DynamoDbTripRepositoryOptions {
  readonly tableName: string;
  readonly client: Pick<DynamoDBDocumentClient, "send">;
  readonly activeIndexName?: string;
}

/**
 * DynamoDB adapter for TripRepository.
 * Uses sparse GSI (`ActiveTripsIndex`) for active queries without full-table scans,
 * and `stateEpoch` conditional expressions for optimistic concurrency.
 */
export class DynamoDbTripRepository implements TripRepository {
  private readonly tableName: string;
  private readonly client: Pick<DynamoDBDocumentClient, "send">;
  private readonly activeIndexName: string;

  constructor(options: DynamoDbTripRepositoryOptions) {
    if (!options.tableName || options.tableName.trim().length === 0) {
      throw new Error("DynamoDbTripRepository requires a non-empty tableName.");
    }
    this.tableName = options.tableName;
    this.client = options.client;
    this.activeIndexName = options.activeIndexName ?? ACTIVE_TRIPS_INDEX_NAME;
  }

  async create(trip: TripRecord): Promise<TripRecord> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: toStoredItem(trip),
          ConditionExpression: "attribute_not_exists(tripId)"
        })
      );
      return trip;
    } catch (error) {
      if (isConditionalCheckFailed(error)) {
        throw new Error(`Trip ${trip.tripId} already exists.`);
      }
      throw error;
    }
  }

  async getById(tripId: string): Promise<TripRecord | null> {
    const result = await this.client.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { tripId }
      })
    );
    const item = result.Item as StoredTripItem | undefined;
    return item ? fromStoredItem(item) : null;
  }

  async listActive(): Promise<readonly TripRecord[]> {
    const trips: TripRecord[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;

    do {
      const result = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: this.activeIndexName,
          KeyConditionExpression: "activePartition = :activePartition",
          ExpressionAttributeValues: {
            ":activePartition": ACTIVE_PARTITION_VALUE
          },
          ScanIndexForward: false,
          ...(exclusiveStartKey !== undefined ? { ExclusiveStartKey: exclusiveStartKey } : {})
        })
      );

      for (const raw of (result.Items ?? []) as StoredTripItem[]) {
        const trip = fromStoredItem(raw);
        if (trip.active) {
          trips.push(trip);
        }
      }

      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey !== undefined);

    return trips;
  }

  async save(trip: TripRecord, options?: SaveTripOptions): Promise<TripRecord> {
    const conditionClauses: string[] = ["attribute_exists(tripId)"];
    const expressionValues: Record<string, unknown> = {};

    if (options?.expectedStateEpoch !== undefined) {
      conditionClauses.push("stateEpoch = :expectedStateEpoch");
      expressionValues[":expectedStateEpoch"] = options.expectedStateEpoch;
    }
    if (options?.expectedUpdatedAt !== undefined) {
      conditionClauses.push("updatedAt = :expectedUpdatedAt");
      expressionValues[":expectedUpdatedAt"] = options.expectedUpdatedAt;
    }

    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: toStoredItem(trip),
          ConditionExpression: conditionClauses.join(" AND "),
          ...(Object.keys(expressionValues).length > 0
            ? { ExpressionAttributeValues: expressionValues }
            : {})
        })
      );
      return trip;
    } catch (error) {
      if (isConditionalCheckFailed(error)) {
        throw new TripConcurrencyError(trip.tripId, options?.expectedStateEpoch);
      }
      throw error;
    }
  }
}
