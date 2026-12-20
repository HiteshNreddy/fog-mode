import trainsData from "../data/trains.json";
import {
  findStationItem,
  evaluateTransferDetour,
  getRouteTransferSuggestions
} from "./routeSuggestions";
import {
  inferPlatformRelation,
  isoToIstDateKey,
  istDateAndTimeToIso,
  type JourneyFormValues
} from "./journeyForm";

export interface TrainCatalogEntry {
  readonly serviceId: string;
  readonly lineName: string;
  readonly origin: string;
  readonly destination: string;
  readonly scheduledTime: string;
  readonly platform?: string;
  readonly leg: number;
}

export const TRAIN_CATALOG: readonly TrainCatalogEntry[] = trainsData;

export type StationField = "leg1Origin" | "leg1Destination" | "leg2Destination";
export type LegNumber = 1 | 2;

function normalizeStation(value: string): string {
  return findStationItem(value)?.code ?? value.trim().toLowerCase();
}

export function findTrainById(
  serviceId: string,
  catalog: readonly TrainCatalogEntry[] = TRAIN_CATALOG
): TrainCatalogEntry | undefined {
  const normalized = serviceId.trim().toLowerCase();
  return catalog.find((train) => train.serviceId.toLowerCase() === normalized);
}

export function legStations(
  values: JourneyFormValues,
  leg: LegNumber
): { readonly origin: string; readonly destination: string } {
  return leg === 1
    ? { origin: values.leg1Origin, destination: values.leg1Destination }
    : { origin: values.leg2Origin, destination: values.leg2Destination };
}

export function trainMatchesSegment(
  train: TrainCatalogEntry,
  origin: string,
  destination: string
): boolean {
  return (
    normalizeStation(train.origin) === normalizeStation(origin) &&
    normalizeStation(train.destination) === normalizeStation(destination)
  );
}

/** Clears service fields that would otherwise describe a different route. */
export function clearLegTrainFields(
  values: JourneyFormValues,
  leg: LegNumber
): JourneyFormValues {
  const cleared: JourneyFormValues =
    leg === 1
      ? {
          ...values,
          leg1ServiceId: "",
          leg1LineName: "",
          leg1ScheduledTime: "",
          leg1Platform: ""
        }
      : {
          ...values,
          leg2ServiceId: "",
          leg2LineName: "",
          leg2ScheduledTime: "",
          leg2Platform: ""
        };
  return { ...cleared, platformRelation: "unknown" };
}

export interface StationChangeResult {
  readonly values: JourneyFormValues;
  readonly clearedLegs: readonly LegNumber[];
}

/**
 * Applies a station edit, keeps the transfer station in sync, forgets any
 * preset that could overwrite edited times, and clears train details that no
 * longer match the selected segment.
 */
export function applyStationChange(
  values: JourneyFormValues,
  field: StationField,
  stationName: string,
  catalog: readonly TrainCatalogEntry[] = TRAIN_CATALOG
): StationChangeResult {
  const normalizedName = stationName.trim();
  let updated: JourneyFormValues = {
    ...values,
    [field]: normalizedName,
    selectedPresetId: ""
  };
  if (field === "leg1Destination") {
    updated = { ...updated, leg2Origin: normalizedName };
  }

  const clearedLegs: LegNumber[] = [];
  for (const leg of [1, 2] as const) {
    const selected = findTrainById(
      leg === 1 ? values.leg1ServiceId : values.leg2ServiceId,
      catalog
    );
    if (!selected) {
      continue;
    }
    const segment = legStations(updated, leg);
    if (!trainMatchesSegment(selected, segment.origin, segment.destination)) {
      updated = clearLegTrainFields(updated, leg);
      clearedLegs.push(leg);
    }
  }

  return { values: updated, clearedLegs };
}

export interface TrainSelectionResult {
  readonly values: JourneyFormValues;
  readonly mismatchedTrain: TrainCatalogEntry | null;
}

/**
 * Adopts a catalog train's name/time/platform without silently rewriting the
 * traveller's stations. Returns the train when it does not serve the segment
 * so the form can show an explicit warning.
 */
export function applyTrainSelection(
  values: JourneyFormValues,
  leg: LegNumber,
  rawId: string,
  catalog: readonly TrainCatalogEntry[] = TRAIN_CATALOG
): TrainSelectionResult {
  if (!rawId.trim()) {
    return { values: clearLegTrainFields(values, leg), mismatchedTrain: null };
  }

  const matched = findTrainById(rawId, catalog);
  if (!matched) {
    return {
      values: {
        ...values,
        selectedPresetId: "",
        ...(leg === 1 ? { leg1ServiceId: rawId } : { leg2ServiceId: rawId })
      },
      mismatchedTrain: null
    };
  }

  const dateKey =
    leg === 1 ? isoToIstDateKey(values.leg1ScheduledTime) : isoToIstDateKey(values.leg2ScheduledTime);
  const nextIso = istDateAndTimeToIso(dateKey, matched.scheduledTime);
  const nextPlatform = matched.platform ?? "";

  const updated: JourneyFormValues = {
    ...values,
    selectedPresetId: "",
    ...(leg === 1
      ? {
          leg1ServiceId: matched.serviceId,
          leg1LineName: matched.lineName,
          leg1ScheduledTime: nextIso,
          leg1Platform: nextPlatform
        }
      : {
          leg2ServiceId: matched.serviceId,
          leg2LineName: matched.lineName,
          leg2ScheduledTime: nextIso,
          leg2Platform: nextPlatform
        }),
    platformRelation: inferPlatformRelation(
      leg === 1 ? nextPlatform : values.leg1Platform,
      leg === 2 ? nextPlatform : values.leg2Platform
    )
  };

  const segment = legStations(values, leg);
  return {
    values: updated,
    mismatchedTrain: trainMatchesSegment(matched, segment.origin, segment.destination)
      ? null
      : matched
  };
}

export function getTrainOptionsForLeg(
  values: JourneyFormValues,
  leg: LegNumber,
  catalog: readonly TrainCatalogEntry[] = TRAIN_CATALOG
): readonly TrainCatalogEntry[] {
  const segment = legStations(values, leg);
  return catalog.filter(
    (train) => train.leg === leg && trainMatchesSegment(train, segment.origin, segment.destination)
  );
}

export interface MismatchedTrainInfo {
  readonly leg: LegNumber;
  readonly train: TrainCatalogEntry;
}

export function findMismatchedTrain(values: JourneyFormValues): MismatchedTrainInfo | null {
  for (const leg of [1, 2] as const) {
    const train = findTrainById(
      leg === 1 ? values.leg1ServiceId : values.leg2ServiceId
    );
    if (!train) {
      continue;
    }
    const segment = legStations(values, leg);
    if (!trainMatchesSegment(train, segment.origin, segment.destination)) {
      return { leg, train };
    }
  }
  return null;
}

export function swapJourneyEndpoints(values: JourneyFormValues): JourneyFormValues {
  const swapped: JourneyFormValues = {
    ...values,
    leg1Origin: values.leg2Destination,
    leg2Destination: values.leg1Origin,
    selectedPresetId: ""
  };
  return clearLegTrainFields(clearLegTrainFields(swapped, 1), 2);
}

export interface TransferGuidance {
  readonly suggestedCodes: readonly string[];
  readonly recommendedTransferName: string | null;
  readonly isHighDetour: boolean;
  readonly detourRatio: number | null;
}

/** Route-aware transfer suggestions plus a detour warning for manual edits. */
export function getTransferGuidance(values: JourneyFormValues): TransferGuidance {
  const suggestions = getRouteTransferSuggestions(values.leg1Origin, values.leg2Destination);
  const detour = evaluateTransferDetour(
    values.leg1Origin,
    values.leg1Destination,
    values.leg2Destination
  );
  return {
    suggestedCodes: suggestions.suggestedCodes,
    recommendedTransferName:
      detour.suggestedTransfer?.name ?? suggestions.bestTransfer?.name ?? null,
    isHighDetour: detour.isHighDetour,
    detourRatio: detour.detourRatio
  };
}
