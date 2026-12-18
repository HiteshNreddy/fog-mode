import type { TripRecord } from "@fog-mode/shared";
import {
  TripConcurrencyError,
  type SaveTripOptions,
  type TripRepository
} from "./tripRepository.js";

export class InMemoryTripRepository implements TripRepository {
  private readonly trips = new Map<string, TripRecord>();

  async create(trip: TripRecord): Promise<TripRecord> {
    if (this.trips.has(trip.tripId)) {
      throw new Error(`Trip ${trip.tripId} already exists.`);
    }
    this.trips.set(trip.tripId, trip);
    return trip;
  }

  async getById(tripId: string): Promise<TripRecord | null> {
    return this.trips.get(tripId) ?? null;
  }

  async listActive(): Promise<readonly TripRecord[]> {
    return Array.from(this.trips.values()).filter((trip) => trip.active);
  }

  async save(trip: TripRecord, options?: SaveTripOptions): Promise<TripRecord> {
    const existing = this.trips.get(trip.tripId);
    if (!existing) {
      throw new Error(`Trip ${trip.tripId} does not exist.`);
    }
    if (
      options?.expectedStateEpoch !== undefined &&
      existing.stateEpoch !== options.expectedStateEpoch
    ) {
      throw new TripConcurrencyError(trip.tripId, options.expectedStateEpoch);
    }
    if (
      options?.expectedUpdatedAt !== undefined &&
      existing.updatedAt !== options.expectedUpdatedAt
    ) {
      throw new TripConcurrencyError(trip.tripId, options.expectedStateEpoch);
    }
    this.trips.set(trip.tripId, trip);
    return trip;
  }
}
