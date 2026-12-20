import { useSyncExternalStore } from "react";
import bn from "./locales/bn.json";
import en from "./locales/en.json";
import gu from "./locales/gu.json";
import hi from "./locales/hi.json";
import kn from "./locales/kn.json";
import ml from "./locales/ml.json";
import mr from "./locales/mr.json";
import ta from "./locales/ta.json";
import te from "./locales/te.json";
import { SUPPORTED_LOCALES, type LocaleCode, type TranslationParams } from "./types";

export { formatIstDateTime, formatIstTime, formatNumber, RAILWAY_TIME_ZONE, resolveIntlLocale, USE_LATIN_DIGITS } from "./format";
export { localizeStationName } from "./stations";
export { SUPPORTED_LOCALES, type LocaleCode, type TranslationParams } from "./types";

export const LOCALE_STORAGE_KEY = "fog-mode.locale";

type NestedDictionary = { readonly [key: string]: string | NestedDictionary };

type DotPaths<T> = T extends string
  ? never
  : {
      [K in keyof T & string]: T[K] extends string
        ? K
        : T[K] extends Record<string, unknown>
          ? `${K}.${DotPaths<T[K]>}`
          : never;
    }[keyof T & string];

/**
 * Strips `_one` / `_other` suffixes so plural bases are also valid typed keys.
 */
type PluralBase<K extends string> = K extends `${infer Base}_one` | `${infer Base}_other`
  ? Base
  : never;

export type RawTranslationKey = DotPaths<typeof en>;
export type TranslationKey = RawTranslationKey | PluralBase<RawTranslationKey>;

const DEFAULT_LOCALE: LocaleCode = "en";

const LOCALE_BUNDLES: Partial<Record<LocaleCode, NestedDictionary>> = {
  en: en as NestedDictionary,
  hi: hi as NestedDictionary,
  kn: kn as NestedDictionary,
  ta: ta as NestedDictionary,
  te: te as NestedDictionary,
  ml: ml as NestedDictionary,
  mr: mr as NestedDictionary,
  bn: bn as NestedDictionary,
  gu: gu as NestedDictionary
};

export function registerLocaleBundle(code: LocaleCode, bundle: NestedDictionary): void {
  LOCALE_BUNDLES[code] = bundle;
}

function isSupportedLocale(value: string | null | undefined): value is LocaleCode {
  if (!value) {
    return false;
  }
  return SUPPORTED_LOCALES.some((item) => item.code === value);
}

function readStoredLocale(): LocaleCode | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isSupportedLocale(saved) ? saved : null;
  } catch {
    return null;
  }
}

function writeStoredLocale(locale: LocaleCode): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage quota or restricted-mode errors cleanly.
  }
}

function detectNavigatorLocale(): LocaleCode | null {
  if (typeof navigator === "undefined") {
    return null;
  }
  const candidates: readonly string[] =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : navigator.language
        ? [navigator.language]
        : [];
  for (const tag of candidates) {
    const normalized = tag.toLowerCase();
    const base = normalized.split("-")[0];
    if (isSupportedLocale(base) && LOCALE_BUNDLES[base] !== undefined) {
      return base;
    }
  }
  return null;
}

export function resolveInitialLocale(): LocaleCode {
  const stored = readStoredLocale();
  if (stored && LOCALE_BUNDLES[stored] !== undefined) {
    return stored;
  }
  return detectNavigatorLocale() ?? DEFAULT_LOCALE;
}

function lookupPath(dict: NestedDictionary | undefined, key: string): string | undefined {
  if (!dict) {
    return undefined;
  }
  const parts = key.split(".");
  let current: string | NestedDictionary | undefined = dict;
  for (const part of parts) {
    if (current === undefined || typeof current === "string") {
      return undefined;
    }
    current = current[part];
  }
  return typeof current === "string" ? current : undefined;
}

function isDevEnvironment(): boolean {
  try {
    return Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
}

function warnDev(message: string): void {
  if (isDevEnvironment() && typeof console !== "undefined") {
    console.warn(`[i18n] ${message}`);
  }
}

function resolvePluralSuffix(locale: LocaleCode, count: number): "one" | "other" {
  try {
    const category = new Intl.PluralRules(locale).select(count);
    return category === "one" ? "one" : "other";
  } catch {
    return count === 1 ? "one" : "other";
  }
}

function interpolate(template: string, params: TranslationParams | undefined): string {
  if (!params) {
    return template;
  }
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined) {
      warnDev(`Missing interpolation param '${name}' for template: ${template}`);
      return "";
    }
    return String(value);
  });
}

function lookupWithPlural(
  dict: NestedDictionary | undefined,
  key: string,
  locale: LocaleCode,
  params: TranslationParams | undefined
): string | undefined {
  const count = typeof params?.count === "number" ? params.count : undefined;
  if (count !== undefined) {
    const pluralKey = `${key}_${resolvePluralSuffix(locale, count)}`;
    const pluralHit = lookupPath(dict, pluralKey);
    if (pluralHit !== undefined) {
      return pluralHit;
    }
    const otherHit = lookupPath(dict, `${key}_other`);
    if (otherHit !== undefined) {
      return otherHit;
    }
  }
  return lookupPath(dict, key);
}

/**
 * Translates a semantic key for the given locale (falling back to English).
 * Never returns a raw key string: if missing in both active locale and `en`,
 * returns an empty string and logs a warning in dev mode only.
 */
export function translate(
  locale: LocaleCode,
  key: TranslationKey | (string & {}),
  params?: TranslationParams
): string {
  const activeBundle = LOCALE_BUNDLES[locale];
  const activeTemplate = lookupWithPlural(activeBundle, key, locale, params);
  if (activeTemplate !== undefined) {
    return interpolate(activeTemplate, params);
  }

  const enTemplate = lookupWithPlural(LOCALE_BUNDLES.en, key, DEFAULT_LOCALE, params);
  if (enTemplate !== undefined) {
    if (locale !== DEFAULT_LOCALE) {
      warnDev(`Missing key '${key}' in locale '${locale}', fell back to 'en'.`);
    }
    return interpolate(enTemplate, params);
  }

  warnDev(`Missing key '${key}' in fallback locale 'en'.`);
  return "";
}

function syncDocumentMetadata(locale: LocaleCode): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.lang = locale;
  const title = translate(locale, "meta.documentTitle");
  if (title) {
    document.title = title;
  }
}

let currentLocale: LocaleCode = DEFAULT_LOCALE;
const listeners = new Set<() => void>();
let initialized = false;

function ensureInitialized(): void {
  if (initialized) {
    return;
  }
  initialized = true;
  currentLocale = resolveInitialLocale();
  syncDocumentMetadata(currentLocale);
}

export function getLocale(): LocaleCode {
  ensureInitialized();
  return currentLocale;
}

export function getAvailableLocales() {
  return SUPPORTED_LOCALES.filter((item) => LOCALE_BUNDLES[item.code] !== undefined);
}

export function setLocale(nextLocale: LocaleCode): void {
  ensureInitialized();
  const target = LOCALE_BUNDLES[nextLocale] !== undefined ? nextLocale : DEFAULT_LOCALE;
  if (currentLocale === target) {
    syncDocumentMetadata(target);
    return;
  }
  currentLocale = target;
  writeStoredLocale(target);
  syncDocumentMetadata(target);
  listeners.forEach((listener) => listener());
}

/**
 * Resets locale state (intended for tests).
 */
export function resetLocaleForTests(nextLocale: LocaleCode = DEFAULT_LOCALE): void {
  initialized = true;
  currentLocale = LOCALE_BUNDLES[nextLocale] !== undefined ? nextLocale : DEFAULT_LOCALE;
  syncDocumentMetadata(currentLocale);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function t(key: TranslationKey, params?: TranslationParams): string {
  return translate(getLocale(), key, params);
}

export function useI18n(): {
  readonly locale: LocaleCode;
  readonly setLocale: (next: LocaleCode) => void;
  readonly t: (key: TranslationKey, params?: TranslationParams) => string;
} {
  ensureInitialized();
  const locale = useSyncExternalStore(subscribe, getLocale, () => DEFAULT_LOCALE);
  return {
    locale,
    setLocale,
    t: (key: TranslationKey, params?: TranslationParams) => translate(locale, key, params)
  };
}
