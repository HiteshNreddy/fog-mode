import type { AlertEventRecord } from "@fog-mode/shared";

export interface RecordAlertResult {
  readonly recorded: boolean;
  readonly record: AlertEventRecord;
}

export interface AlertRepository {
  /**
   * Atomically records an alert transition if its `idempotencyKey` has not been seen.
   * Distributed implementations (e.g., DynamoDB) MUST enforce this via a conditional
   * write (`ConditionExpression: "attribute_not_exists(idempotencyKey)"`).
   */
  recordTransitionIfNew(record: AlertEventRecord): Promise<RecordAlertResult>;
  listByTripId(tripId: string): Promise<readonly AlertEventRecord[]>;
  listAll(): Promise<readonly AlertEventRecord[]>;
}
