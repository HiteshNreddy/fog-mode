import type { TripRecord } from "@fog-mode/shared";

export class TripConcurrencyError extends Error {
  constructor(tripId: string, expectedStateEpoch?: number) {
    super(
      expectedStateEpoch !== undefined
        ? `Trip '${tripId}' was modified concurrently (expected stateEpoch ${expectedStateEpoch}).`
        : `Trip '${tripId}' was modified concurrently.`
    );
    this.name = "TripConcurrencyError";
  }
}

export interface SaveTripOptions {
  readonly expectedStateEpoch?: number;
  readonly expectedUpdatedAt?: string;
}

export interface TripRepository {
  create(trip: TripRecord): Promise<TripRecord>;
  getById(tripId: string): Promise<TripRecord | null>;
  listActive(): Promise<readonly TripRecord[]>;
  save(trip: TripRecord, options?: SaveTripOptions): Promise<TripRecord>;
}
