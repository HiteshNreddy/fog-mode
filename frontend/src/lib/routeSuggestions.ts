import stationsData from "../data/stations.json";

export interface StationCatalogItem {
  readonly name: string;
  readonly code: string;
  readonly city?: string;
  readonly state: string;
  readonly lat?: number;
  readonly lng?: number;
  readonly popular?: boolean;
}

export const ALL_STATIONS: readonly StationCatalogItem[] = stationsData;

const STATION_ALIASES: Readonly<Record<string, string>> = {
  "bengaluru city": "SBC",
  "bengaluru": "SBC",
  "yesvantpur junction": "YPR",
  "mysuru": "MYS",
  "hassan": "HAS",
  "hubballi junction": "UBL",
  "coimbatore junction": "CBE",
  "ernakulam junction": "ERS"
};

/**
 * Ordered Indian Railways corridors used to rank logical intermediate transfer stations.
 */
const RAIL_CORRIDORS: readonly (readonly string[])[] = [
  ["SBC", "MYA", "MYS", "HAS", "SKLR", "SBHR", "MAJN", "MAQ"],
  ["SBC", "YPR", "TK", "ASK", "HAS", "SKLR", "SBHR", "MAJN", "MAQ"],
  ["SBC", "YPR", "TK", "ASK", "SMET"],
  ["SBC", "YPR", "TK", "ASK", "UBL", "DWR", "BGM", "PUNE", "CSMT"],
  ["MAS", "KPD", "JTJ", "SBC", "MYA", "MYS"],
  ["MAS", "KPD", "JTJ", "SA", "ED", "CBE", "PGT", "TCR", "ERS", "TVC"],
  ["MAQ", "MAJN", "UD", "KAWR", "MAO", "PUNE", "CSMT"],
  ["MAQ", "MAJN", "CLT", "TCR", "ERS", "TVC"],
  ["SBC", "KPD", "TPTY", "BZA", "VSKP", "HWH"],
  ["SBC", "SC", "NGP", "ET", "BPL", "VGLJ", "AGC", "NZM", "NDLS"],
  ["CSMT", "PUNE", "SC", "BZA", "VSKP"],
  ["MMCT", "ST", "BRC", "ADI", "JP", "NDLS"],
  ["CSMT", "ST", "BRC", "NDLS", "CDG", "ASR"],
  ["NDLS", "CNB", "PRYJ", "BSB", "PNBE", "HWH"],
  ["NDLS", "CNB", "LKO", "BSB"],
  ["MAS", "ED", "MDU", "TVC"]
];

const EARTH_RADIUS_KM = 6371;
export const HIGH_DETOUR_RATIO_THRESHOLD = 1.6;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findStationItem(
  nameOrCode: string,
  stations: readonly StationCatalogItem[] = ALL_STATIONS
): StationCatalogItem | undefined {
  const trimmed = nameOrCode.trim().toLowerCase();
  if (!trimmed) {
    return undefined;
  }
  const aliasCode = STATION_ALIASES[trimmed];
  return stations.find(
    (s) =>
      s.name.toLowerCase() === trimmed ||
      s.code.toLowerCase() === trimmed ||
      (aliasCode !== undefined && s.code === aliasCode)
  );
}

export interface RouteTransferSuggestions {
  readonly suggestedCodes: readonly string[];
  readonly suggestedStations: readonly StationCatalogItem[];
  readonly bestTransfer: StationCatalogItem | null;
}

/**
 * Ranks intermediate transfer stations for a (From, To) pair by:
 * 1) appearing strictly between From and To on a real rail corridor, then
 * 2) minimizing geographic detour ratio: (dist(From, X) + dist(X, To)) / dist(From, To).
 */
export function getRouteTransferSuggestions(
  fromNameOrCode: string,
  toNameOrCode: string,
  stations: readonly StationCatalogItem[] = ALL_STATIONS
): RouteTransferSuggestions {
  const from = findStationItem(fromNameOrCode, stations);
  const to = findStationItem(toNameOrCode, stations);
  if (!from || !to || from.code === to.code) {
    return { suggestedCodes: [], suggestedStations: [], bestTransfer: null };
  }

  const corridorScores = new Map<string, number>();
  for (const corridor of RAIL_CORRIDORS) {
    const fromIdx = corridor.indexOf(from.code);
    const toIdx = corridor.indexOf(to.code);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) {
      continue;
    }
    const low = Math.min(fromIdx, toIdx);
    const high = Math.max(fromIdx, toIdx);
    for (let i = low + 1; i < high; i += 1) {
      const code = corridor[i]!;
      // Prefer stations closer to the midpoint of the corridor segment.
      const midpointDist = Math.abs(i - (low + high) / 2);
      const prev = corridorScores.get(code);
      if (prev === undefined || midpointDist < prev) {
        corridorScores.set(code, midpointDist);
      }
    }
  }

  const hasCoords =
    typeof from.lat === "number" &&
    typeof from.lng === "number" &&
    typeof to.lat === "number" &&
    typeof to.lng === "number";
  const directKm = hasCoords
    ? Math.max(1, haversineKm(from.lat!, from.lng!, to.lat!, to.lng!))
    : null;

  interface RankedCandidate {
    readonly station: StationCatalogItem;
    readonly onCorridor: boolean;
    readonly corridorMidDist: number;
    readonly detourRatio: number;
  }

  const ranked: RankedCandidate[] = [];
  for (const station of stations) {
    if (station.code === from.code || station.code === to.code) {
      continue;
    }
    const onCorridor = corridorScores.has(station.code);
    const corridorMidDist = corridorScores.get(station.code) ?? Number.POSITIVE_INFINITY;

    let detourRatio = 1.5;
    if (directKm !== null && typeof station.lat === "number" && typeof station.lng === "number") {
      const d1 = haversineKm(from.lat!, from.lng!, station.lat, station.lng);
      const d2 = haversineKm(station.lat, station.lng, to.lat!, to.lng!);
      detourRatio = (d1 + d2) / directKm;
    }

    if (onCorridor || detourRatio <= 1.35) {
      ranked.push({ station, onCorridor, corridorMidDist, detourRatio });
    }
  }

  ranked.sort((a, b) => {
    if (a.onCorridor !== b.onCorridor) {
      return a.onCorridor ? -1 : 1;
    }
    if (Math.abs(a.detourRatio - b.detourRatio) > 0.08) {
      return a.detourRatio - b.detourRatio;
    }
    if (a.corridorMidDist !== b.corridorMidDist) {
      return a.corridorMidDist - b.corridorMidDist;
    }
    return a.station.name.localeCompare(b.station.name);
  });

  const top = ranked.slice(0, 8).map((r) => r.station);
  return {
    suggestedCodes: top.map((s) => s.code),
    suggestedStations: top,
    bestTransfer: top[0] ?? null
  };
}

export interface TransferDetourCheck {
  readonly isHighDetour: boolean;
  readonly detourRatio: number | null;
  readonly suggestedTransfer: StationCatalogItem | null;
}

/**
 * Checks whether a manually chosen transfer station introduces a large geographic
 * detour (> 1.6x direct distance) between From and To.
 */
export function evaluateTransferDetour(
  fromNameOrCode: string,
  transferNameOrCode: string,
  toNameOrCode: string,
  stations: readonly StationCatalogItem[] = ALL_STATIONS
): TransferDetourCheck {
  const from = findStationItem(fromNameOrCode, stations);
  const transfer = findStationItem(transferNameOrCode, stations);
  const to = findStationItem(toNameOrCode, stations);

  if (
    !from ||
    !transfer ||
    !to ||
    from.code === to.code ||
    transfer.code === from.code ||
    transfer.code === to.code ||
    typeof from.lat !== "number" ||
    typeof from.lng !== "number" ||
    typeof transfer.lat !== "number" ||
    typeof transfer.lng !== "number" ||
    typeof to.lat !== "number" ||
    typeof to.lng !== "number"
  ) {
    return { isHighDetour: false, detourRatio: null, suggestedTransfer: null };
  }

  const directKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
  if (directKm < 10) {
    return { isHighDetour: false, detourRatio: null, suggestedTransfer: null };
  }

  const viaKm =
    haversineKm(from.lat, from.lng, transfer.lat, transfer.lng) +
    haversineKm(transfer.lat, transfer.lng, to.lat, to.lng);
  const ratio = Math.round((viaKm / directKm) * 10) / 10;

  if (ratio <= HIGH_DETOUR_RATIO_THRESHOLD) {
    return { isHighDetour: false, detourRatio: ratio, suggestedTransfer: null };
  }

  const suggestions = getRouteTransferSuggestions(from.code, to.code, stations);
  return {
    isHighDetour: true,
    detourRatio: ratio,
    suggestedTransfer: suggestions.bestTransfer
  };
}
