const STATION_NAME_TO_CODE: Readonly<Record<string, string>> = {
  "ksr bengaluru": "SBC",
  "bengaluru city": "SBC",
  "bengaluru": "SBC",
  "yesvantpur jn": "YPR",
  "yesvantpur junction": "YPR",
  "smvt bengaluru": "SMVB",
  "mysuru junction": "MYS",
  "mysuru": "MYS",
  "mandya": "MYA",
  "hassan junction": "HAS",
  "hassan": "HAS",
  "sakleshpur": "SKLR",
  "mangaluru central": "MAQ",
  "mangaluru junction": "MAJN",
  "subrahmanya road": "SBHR",
  "hubballi jn": "UBL",
  "hubballi junction": "UBL",
  "dharwad": "DWR",
  "belagavi": "BGM",
  "shivamogga town": "SMET",
  "tumakuru": "TK",
  "arsikere junction": "ASK",
  "udupi": "UD",
  "karwar": "KAWR",
  "chennai central": "MAS",
  "coimbatore jn": "CBE",
  "coimbatore junction": "CBE",
  "ernakulam jn": "ERS",
  "ernakulam junction": "ERS",
  "kozhikode": "CLT",
  "secunderabad junction": "SC",
  "madgaon junction": "MAO"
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
