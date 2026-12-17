import type { AlertEventRecord } from "@fog-mode/shared";
import type { AlertRepository, RecordAlertResult } from "./alertRepository.js";

/**
 * In-memory AlertRepository for local development and single-process tests.
 *
 * Concurrency limitation: atomic check-and-insert relies on synchronous Map lookup
 * and insertion within a single Node.js event-loop turn (no `await` between check
 * and write). It guarantees deduplication only within one Node.js process; a
 * distributed DynamoDB adapter must use `attribute_not_exists(idempotencyKey)`
 * conditional writes.
 */
export class InMemoryAlertRepository implements AlertRepository {
  private readonly byIdempotencyKey = new Map<string, AlertEventRecord>();
  private readonly eventsInOrder: AlertEventRecord[] = [];

  async recordTransitionIfNew(record: AlertEventRecord): Promise<RecordAlertResult> {
    const existing = this.byIdempotencyKey.get(record.idempotencyKey);
    if (existing) {
      return {
        recorded: false,
        record: existing
      };
    }

    this.byIdempotencyKey.set(record.idempotencyKey, record);
    this.eventsInOrder.push(record);
    return {
      recorded: true,
      record
    };
  }

  async listByTripId(tripId: string): Promise<readonly AlertEventRecord[]> {
    return this.eventsInOrder.filter((event) => event.tripId === tripId);
  }

  async listAll(): Promise<readonly AlertEventRecord[]> {
    return [...this.eventsInOrder];
  }
}
