import type { DataSourceMetadata, TimetableService } from "@fog-mode/shared";

export interface FeedQuery {
  readonly tripId?: string;
  readonly leg1ServiceId: string;
  readonly leg2ServiceId: string;
  readonly leg1Origin?: string;
  readonly leg1Destination?: string;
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

export interface BackupServicesQuery {
  readonly origin: string;
  readonly destination: string;
  readonly leg2ScheduledTime: string;
}

export interface BackupServicesResult {
  readonly source: "LIVE_RAILKIT" | "DEMO_SIMULATED";
  readonly services: readonly TimetableService[];
}

export interface FeedProvider {
  getFeedReading(query: FeedQuery): Promise<FeedReading> | FeedReading;
  getBackupServices?(
    query: BackupServicesQuery
  ): Promise<BackupServicesResult> | BackupServicesResult;
}
