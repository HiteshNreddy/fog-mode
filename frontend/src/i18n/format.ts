/**
 * Locale-aware number and date/time formatting helpers.
 * Uses Latin digits by default for railway-display readability across all locales.
 */
export const USE_LATIN_DIGITS = true;

export const RAILWAY_TIME_ZONE = "Asia/Kolkata";

const ISO_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

function parseTimezoneIsoMs(value: string): number | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  const match = ISO_TZ_REGEX.exec(value.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;
  const ms = match[7] ? Number(match[7].padEnd(3, "0")) : 0;
  const tzToken = match[8]!;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const localAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const check = new Date(localAsUtcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  if (tzToken === "Z") {
    return localAsUtcMs;
  }
  const sign = match[9] === "-" ? -1 : 1;
  const offsetHours = Number(match[10]);
  const offsetMinutes = Number(match[11]);
  if (offsetHours > 23 || offsetMinutes > 59) {
    return null;
  }
  return localAsUtcMs - sign * (offsetHours * 60 + offsetMinutes) * 60_000;
}

export function resolveIntlLocale(locale: string): string {
  const base = locale === "en" ? "en-IN" : `${locale}-IN`;
  return USE_LATIN_DIGITS ? `${base}-u-nu-latn` : base;
}

export function formatNumber(
  value: number,
  locale: string,
  options?: Intl.NumberFormatOptions
): string {
  try {
    return new Intl.NumberFormat(resolveIntlLocale(locale), {
      ...(USE_LATIN_DIGITS ? { numberingSystem: "latn" } : {}),
      ...options
    }).format(value);
  } catch {
    return String(value);
  }
}

export function formatIstTime(iso: string, locale: string): string {
  const ms = parseTimezoneIsoMs(iso);
  if (ms === null) {
    return iso;
  }
  try {
    const formatted = new Intl.DateTimeFormat(resolveIntlLocale(locale), {
      timeZone: RAILWAY_TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      ...(USE_LATIN_DIGITS ? { numberingSystem: "latn" } : {})
    }).format(new Date(ms));
    return `${formatted} IST`;
  } catch {
    return iso;
  }
}

export function formatIstDateTime(iso: string, locale: string): string {
  const ms = parseTimezoneIsoMs(iso);
  if (ms === null) {
    return iso;
  }
  try {
    const datePart = new Intl.DateTimeFormat(resolveIntlLocale(locale), {
      timeZone: RAILWAY_TIME_ZONE,
      day: "2-digit",
      month: "short",
      ...(USE_LATIN_DIGITS ? { numberingSystem: "latn" } : {})
    }).format(new Date(ms));
    return `${datePart}, ${formatIstTime(iso, locale)}`;
  } catch {
    return iso;
  }
}
