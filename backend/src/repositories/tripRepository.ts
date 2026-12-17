import type { TripRecord } from "@fog-mode/shared";

export interface TripRepository {
  create(trip: TripRecord): Promise<TripRecord>;
  getById(tripId: string): Promise<TripRecord | null>;
  listActive(): Promise<readonly TripRecord[]>;
  save(trip: TripRecord): Promise<TripRecord>;
}
