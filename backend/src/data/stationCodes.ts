export interface StationMetadata {
  readonly name: string;
  readonly code: string;
  readonly state: string;
  readonly lat: number;
  readonly lng: number;
  readonly isMajorJunction: boolean;
}

const STATION_METADATA_LIST: readonly StationMetadata[] = [
  { name: "KSR Bengaluru", code: "SBC", state: "Karnataka", lat: 12.9781, lng: 77.5697, isMajorJunction: true },
  { name: "Mysuru Junction", code: "MYS", state: "Karnataka", lat: 12.3152, lng: 76.6448, isMajorJunction: true },
  { name: "Hassan Junction", code: "HAS", state: "Karnataka", lat: 13.0068, lng: 76.1004, isMajorJunction: true },
  { name: "Sakleshpur", code: "SKLR", state: "Karnataka", lat: 12.9442, lng: 75.7866, isMajorJunction: false },
  { name: "Mangaluru Central", code: "MAQ", state: "Karnataka", lat: 12.8644, lng: 74.8421, isMajorJunction: true },
  { name: "Yesvantpur Jn", code: "YPR", state: "Karnataka", lat: 13.0238, lng: 77.5504, isMajorJunction: true },
  { name: "SMVT Bengaluru", code: "SMVB", state: "Karnataka", lat: 13.0056, lng: 77.6416, isMajorJunction: true },
  { name: "Mandya", code: "MYA", state: "Karnataka", lat: 12.5218, lng: 76.8951, isMajorJunction: false },
  { name: "Mangaluru Junction", code: "MAJN", state: "Karnataka", lat: 12.8705, lng: 74.8777, isMajorJunction: true },
  { name: "Subrahmanya Road", code: "SBHR", state: "Karnataka", lat: 12.7077, lng: 75.5653, isMajorJunction: false },
  { name: "Hubballi Jn", code: "UBL", state: "Karnataka", lat: 15.3458, lng: 75.1463, isMajorJunction: true },
  { name: "Dharwad", code: "DWR", state: "Karnataka", lat: 15.4488, lng: 75.0029, isMajorJunction: false },
  { name: "Belagavi", code: "BGM", state: "Karnataka", lat: 15.8497, lng: 74.5131, isMajorJunction: false },
  { name: "Shivamogga Town", code: "SMET", state: "Karnataka", lat: 13.9324, lng: 75.5733, isMajorJunction: false },
  { name: "Tumakuru", code: "TK", state: "Karnataka", lat: 13.3379, lng: 77.1011, isMajorJunction: false },
  { name: "Arsikere Junction", code: "ASK", state: "Karnataka", lat: 13.3143, lng: 76.2564, isMajorJunction: true },
  { name: "Udupi", code: "UD", state: "Karnataka", lat: 13.3358, lng: 74.7694, isMajorJunction: false },
  { name: "Karwar", code: "KAWR", state: "Karnataka", lat: 14.8136, lng: 74.1605, isMajorJunction: false },
  { name: "Chennai Central", code: "MAS", state: "Tamil Nadu", lat: 13.0827, lng: 80.2755, isMajorJunction: true },
  { name: "Katpadi Junction", code: "KPD", state: "Tamil Nadu", lat: 12.9718, lng: 79.1376, isMajorJunction: true },
  { name: "Jolarpettai Junction", code: "JTJ", state: "Tamil Nadu", lat: 12.5679, lng: 78.5736, isMajorJunction: true },
  { name: "Salem Junction", code: "SA", state: "Tamil Nadu", lat: 11.6695, lng: 78.1112, isMajorJunction: true },
  { name: "Erode Junction", code: "ED", state: "Tamil Nadu", lat: 11.3282, lng: 77.7269, isMajorJunction: true },
  { name: "Coimbatore Jn", code: "CBE", state: "Tamil Nadu", lat: 10.9968, lng: 76.9669, isMajorJunction: true },
  { name: "Madurai Junction", code: "MDU", state: "Tamil Nadu", lat: 9.9193, lng: 78.1104, isMajorJunction: true },
  { name: "Palakkad Junction", code: "PGT", state: "Kerala", lat: 10.8053, lng: 76.6438, isMajorJunction: true },
  { name: "Thrissur", code: "TCR", state: "Kerala", lat: 10.5142, lng: 76.2082, isMajorJunction: false },
  { name: "Ernakulam Jn", code: "ERS", state: "Kerala", lat: 9.9685, lng: 76.2903, isMajorJunction: true },
  { name: "Kozhikode", code: "CLT", state: "Kerala", lat: 11.2471, lng: 75.7812, isMajorJunction: false },
  { name: "Thiruvananthapuram Central", code: "TVC", state: "Kerala", lat: 8.4875, lng: 76.9525, isMajorJunction: true },
  { name: "Secunderabad Junction", code: "SC", state: "Telangana", lat: 17.4344, lng: 78.5016, isMajorJunction: true },
  { name: "Hyderabad Deccan", code: "HYB", state: "Telangana", lat: 17.3924, lng: 78.4673, isMajorJunction: true },
  { name: "Tirupati", code: "TPTY", state: "Andhra Pradesh", lat: 13.6288, lng: 79.4192, isMajorJunction: true },
  { name: "Vijayawada Junction", code: "BZA", state: "Andhra Pradesh", lat: 16.5186, lng: 80.6197, isMajorJunction: true },
  { name: "Visakhapatnam", code: "VSKP", state: "Andhra Pradesh", lat: 17.7219, lng: 83.2896, isMajorJunction: true },
  { name: "Madgaon Junction", code: "MAO", state: "Goa", lat: 15.2692, lng: 73.9721, isMajorJunction: true },
  { name: "Pune Junction", code: "PUNE", state: "Maharashtra", lat: 18.5289, lng: 73.8744, isMajorJunction: true },
  { name: "Chhatrapati Shivaji Maharaj Terminus", code: "CSMT", state: "Maharashtra", lat: 18.9398, lng: 72.8355, isMajorJunction: true },
  { name: "Mumbai Central", code: "MMCT", state: "Maharashtra", lat: 18.9696, lng: 72.8193, isMajorJunction: true },
  { name: "Lokmanya Tilak Terminus", code: "LTT", state: "Maharashtra", lat: 19.0699, lng: 72.8919, isMajorJunction: true },
  { name: "Nagpur Junction", code: "NGP", state: "Maharashtra", lat: 21.1525, lng: 79.0885, isMajorJunction: true },
  { name: "Surat", code: "ST", state: "Gujarat", lat: 21.2049, lng: 72.8408, isMajorJunction: true },
  { name: "Vadodara Junction", code: "BRC", state: "Gujarat", lat: 22.3106, lng: 73.1812, isMajorJunction: true },
  { name: "Ahmedabad Junction", code: "ADI", state: "Gujarat", lat: 23.0268, lng: 72.6006, isMajorJunction: true },
  { name: "Bhopal Junction", code: "BPL", state: "Madhya Pradesh", lat: 23.2683, lng: 77.4134, isMajorJunction: true },
  { name: "Itarsi Junction", code: "ET", state: "Madhya Pradesh", lat: 22.6152, lng: 77.7676, isMajorJunction: true },
  { name: "Jhansi Junction", code: "VGLJ", state: "Uttar Pradesh", lat: 25.4384, lng: 78.5597, isMajorJunction: true },
  { name: "Agra Cantt", code: "AGC", state: "Uttar Pradesh", lat: 27.1578, lng: 77.9896, isMajorJunction: true },
  { name: "Kanpur Central", code: "CNB", state: "Uttar Pradesh", lat: 26.4539, lng: 80.3512, isMajorJunction: true },
  { name: "Lucknow Charbagh", code: "LKO", state: "Uttar Pradesh", lat: 26.8318, lng: 80.9195, isMajorJunction: true },
  { name: "Prayagraj Junction", code: "PRYJ", state: "Uttar Pradesh", lat: 25.4449, lng: 81.8286, isMajorJunction: true },
  { name: "Varanasi Junction", code: "BSB", state: "Uttar Pradesh", lat: 25.3277, lng: 82.9873, isMajorJunction: true },
  { name: "Jaipur Junction", code: "JP", state: "Rajasthan", lat: 26.9196, lng: 75.7878, isMajorJunction: true },
  { name: "New Delhi", code: "NDLS", state: "Delhi", lat: 28.6429, lng: 77.2191, isMajorJunction: true },
  { name: "Hazrat Nizamuddin", code: "NZM", state: "Delhi", lat: 28.5889, lng: 77.2535, isMajorJunction: true },
  { name: "Chandigarh", code: "CDG", state: "Chandigarh", lat: 30.7016, lng: 76.8214, isMajorJunction: true },
  { name: "Amritsar Junction", code: "ASR", state: "Punjab", lat: 31.6331, lng: 74.8673, isMajorJunction: true },
  { name: "Patna Junction", code: "PNBE", state: "Bihar", lat: 25.6032, lng: 85.1376, isMajorJunction: true },
  { name: "Howrah Junction", code: "HWH", state: "West Bengal", lat: 22.5839, lng: 88.3426, isMajorJunction: true }
];

const CODE_TO_METADATA: ReadonlyMap<string, StationMetadata> = new Map(
  STATION_METADATA_LIST.map((station) => [station.code, station])
);

const STATION_NAME_TO_CODE: Readonly<Record<string, string>> = {
  "bengaluru city": "SBC",
  "bengaluru": "SBC",
  "yesvantpur junction": "YPR",
  "mysuru": "MYS",
  "hassan": "HAS",
  "hubballi junction": "UBL",
  "coimbatore junction": "CBE",
  "ernakulam junction": "ERS",
  ...Object.fromEntries(STATION_METADATA_LIST.map((s) => [s.name.toLowerCase(), s.code]))
};

/**
 * Resolves a station name or 2-5 char code to an uppercase Indian Railways station code.
 * Returns null if the station cannot be mapped to a known code.
 */
export function resolveStationCode(nameOrCode: string): string | null {
  const trimmed = nameOrCode.trim();
  if (!trimmed) {
    return null;
  }
  const byName = STATION_NAME_TO_CODE[trimmed.toLowerCase()];
  if (byName) {
    return byName;
  }
  if (/^[A-Za-z]{2,5}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return null;
}

/**
 * Returns full station metadata (including lat/lng and junction flag) for a known
 * station name or code, or null when the station is outside the local catalog.
 */
export function getStationMetadata(nameOrCode: string): StationMetadata | null {
  const code = resolveStationCode(nameOrCode);
  if (!code) {
    return null;
  }
  return CODE_TO_METADATA.get(code) ?? null;
}


export function listStations(): readonly StationMetadata[] {
  return STATION_METADATA_LIST;
}

export function haversineKm(
  a: Pick<StationMetadata, "lat" | "lng">,
  b: Pick<StationMetadata, "lat" | "lng">
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface TransferSuggestion {
  station: StationMetadata;
  detourKm: number;
  detourRatio: number;
}

/**
 * Ranks candidate transfer stations between origin and destination by detour.
 * Excludes the origin/destination themselves and prefers junctions on the corridor.
 */
export function suggestTransferStations(
  originNameOrCode: string,
  destinationNameOrCode: string,
  limit = 6
): TransferSuggestion[] {
  const origin = getStationMetadata(originNameOrCode);
  const dest = getStationMetadata(destinationNameOrCode);
  if (!origin || !dest) return [];

  const directKm = Math.max(haversineKm(origin, dest), 1);

  return STATION_METADATA_LIST
    .filter((s) => s.code !== origin.code && s.code !== dest.code)
    .map((station) => {
      const leg1Km = haversineKm(origin, station);
      const leg2Km = haversineKm(station, dest);
      const detourKm = leg1Km + leg2Km - directKm;
      const detourRatio = (leg1Km + leg2Km) / directKm;
      return { station, detourKm, detourRatio };
    })
    .sort((a, b) => {
      // Strongly penalize huge detours (like ERS for SBC -> SKLR)
      const aPenalty = a.detourRatio > 1.6 ? 10000 : 0;
      const bPenalty = b.detourRatio > 1.6 ? 10000 : 0;
      const aScore = a.detourKm + aPenalty - (a.station.isMajorJunction ? 15 : 0);
      const bScore = b.detourKm + bPenalty - (b.station.isMajorJunction ? 15 : 0);
      return aScore - bScore;
    })
    .slice(0, limit);
}
