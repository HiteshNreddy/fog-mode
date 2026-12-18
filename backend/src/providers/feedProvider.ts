import type { DataSourceMetadata } from "@fog-mode/shared";

export interface FeedQuery {
  readonly tripId?: string;
  readonly leg1ServiceId: string;
  readonly leg2ServiceId: string;
  readonly scenarioId?: string;
  readonly fallbackDelayMin?: number;
  readonly now: string | Date;
  readonly lastUpdateAtOverride?: string;
  readonly persistedLastUpdateAt?: string;
  readonly preferPersistedState?: boolean;
}

export interface FeedReading {
  readonly leg1DelayMin: number;
  readonly leg2DelayMin: number;
  readonly lastUpdateAt: string;
  readonly dataSource: DataSourceMetadata;
}

export interface FeedProvider {
  getFeedReading(query: FeedQuery): Promise<FeedReading> | FeedReading;
}
