import type { EvaluateJourneyResponse, JourneyInput, ScenarioPreset, TripRecord } from "@fog-mode/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../src/components/AppShell";
import { ConnectionPreview } from "../src/components/ConnectionPreview";
import { DesignSpecimen } from "../src/components/DesignSpecimen";
import { JourneyCreatorModal } from "../src/components/JourneyCreatorModal";
import type { TripSessionController } from "../src/hooks/useTripSession";
import { localizeDataSourceLabel } from "../src/i18n/backendText";
import {
  formatIstTime,
  formatNumber,
  getAvailableLocales,
  getLocale,
  LOCALE_STORAGE_KEY,
  localizeStationName,
  resetLocaleForTests,
  setLocale,
  SUPPORTED_LOCALES,
  translate,
  USE_LATIN_DIGITS
} from "../src/i18n";
import bn from "../src/i18n/locales/bn.json";
import en from "../src/i18n/locales/en.json";
import gu from "../src/i18n/locales/gu.json";
import hi from "../src/i18n/locales/hi.json";
import kn from "../src/i18n/locales/kn.json";
import ml from "../src/i18n/locales/ml.json";
import mr from "../src/i18n/locales/mr.json";
import ta from "../src/i18n/locales/ta.json";
import te from "../src/i18n/locales/te.json";

const ALL_BUNDLES = { en, hi, kn, ta, te, ml, mr, bn, gu } as const;

function flatten(obj: Record<string, unknown>, prefix = "", out: Record<string, string> = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flatten(value as Record<string, unknown>, full, out);
    } else if (typeof value === "string") {
      out[full] = value;
    }
  }
  return out;
}

function extractPlaceholders(str: string): string[] {
  const found = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(str)) !== null) {
    found.add(match[1]!);
  }
  return [...found].sort();
}

const SAMPLE_JOURNEY: JourneyInput = {
  userBufferMin: 4,
  leg1: {
    serviceId: "FM-165",
    lineName: "Kaveri Express",
    origin: "Bengaluru City",
    destination: "Mysuru Junction",
    scheduledTime: "2026-12-17T06:30:00+05:30",
    estimatedDelayMin: 3,
    platform: "2"
  },
  leg2: {
    serviceId: "FM-268",
    lineName: "Western Ghats Express",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledTime: "2026-12-17T06:51:00+05:30",
    estimatedDelayMin: 0,
    platform: "4"
  }
};

const SAMPLE_SCENARIOS: readonly ScenarioPreset[] = [
  {
    id: "clear-morning",
    title: "Clear Morning",
    description: "Fresh telemetry, minor delay.",
    expectedState: "SAFE",
    now: "2026-12-17T08:15:00Z",
    lastUpdateAt: "2026-12-17T08:14:00Z",
    journey: SAMPLE_JOURNEY
  }
];

const SAMPLE_EVAL: EvaluateJourneyResponse = {
  state: "AT_RISK",
  summary: "Connection at risk due to stale data uncertainty (worst-case slack -4 min).",
  margins: {
    platformRelation: "different",
    platformBufferMin: 8,
    userBufferMin: 4,
    transferNeededMin: 12,
    predictedArrival1: "2026-12-17T06:33:00+05:30",
    dataAgeMin: 24,
    uncertaintyMin: 10,
    slackMin: 6,
    bestCaseSlackMin: 16,
    worstCaseSlackMin: -4
  },
  reasons: [
    { code: "TRANSFER_REQUIREMENT", title: "Transfer requirement", detail: "12 min needed." },
    { code: "LEG1_DELAY", title: "Incoming train delay", detail: "+3 min." },
    { code: "DATA_UNCERTAINTY", title: "Stale telemetry uncertainty", detail: "24 min old." },
    { code: "CONNECTION_SLACK", title: "Tight or uncertain margin", detail: "-4 min worst case." }
  ],
  nextFeasibleService: null,
  dataSource: {
    mode: "DEMO_SIMULATED",
    label: "Simulated Rail Telemetry (Demo Fixture)",
    lastUpdateAt: "2026-12-17T06:01:00+05:30",
    fetchedAt: "2026-12-17T06:25:00+05:30",
    dataAgeMin: 24,
    isStale: true
  }
};

const SAMPLE_TRIP: TripRecord = {
  tripId: "trp_i18n123",
  journey: SAMPLE_JOURNEY,
  currentDelayMin: 3,
  active: true,
  stateEpoch: 1,
  assessment: SAMPLE_EVAL,
  createdAt: "2026-12-17T06:20:00+05:30",
  updatedAt: "2026-12-17T06:25:00+05:30"
};

function makeController(overrides: Partial<TripSessionController> = {}): TripSessionController {
  return {
    hydrationStatus: "ready",
    backendOnline: true,
    offlineMode: false,
    activeTripId: SAMPLE_TRIP.tripId,
    activeTrip: SAMPLE_TRIP,
    trips: [SAMPLE_TRIP],
    scenarios: SAMPLE_SCENARIOS,
    alerts: [],
    newAlertIds: new Set(),
    lastDeduplicated: false,
    recoveryNotice: false,
    staleRecoveryNotice: null,
    lastError: null,
    simBusy: false,
    simFeedback: "idle",
    simError: null,
    monitorBusy: false,
    monitorFeedback: "idle",
    monitorError: null,
    lastMonitorResult: null,
    creatingTrip: false,
    createError: null,
    activeTab: "transfer",
    selectedPresetId: "at-risk-stale",
    delayInput: "3",
    feedAgeInput: "24",
    bootstrap: vi.fn(async () => {}),
    retryLastAction: vi.fn(async () => {}),
    selectTrip: vi.fn(async () => {}),
    createTrackedTrip: vi.fn(async () => null),
    createDemoTrip: vi.fn(async () => null),
    runSimulation: vi.fn(async () => {}),
    runMonitor: vi.fn(async () => {}),
    dismissStaleNotice: vi.fn(),
    dismissError: vi.fn(),
    clearCreateError: vi.fn(),
    setActiveTab: vi.fn(),
    setSelectedPresetId: vi.fn(),
    setDelayInput: vi.fn(),
    setFeedAgeInput: vi.fn(),
    ...overrides
  };
}

afterEach(() => {
  resetLocaleForTests("en");
  vi.restoreAllMocks();
});

describe("custom typed i18n module", () => {
  it("registers all 9 supported locales (en + 8 Indian languages)", () => {
    expect(getAvailableLocales().map((l) => l.code)).toEqual(
      SUPPORTED_LOCALES.map((l) => l.code)
    );
  });

  it("maintains exact key parity and placeholder parity across all 8 translations", () => {
    const enFlat = flatten(en as unknown as Record<string, unknown>);
    const enKeys = Object.keys(enFlat).sort();

    for (const [code, bundle] of Object.entries(ALL_BUNDLES)) {
      if (code === "en") continue;
      const flat = flatten(bundle as unknown as Record<string, unknown>);
      const keys = Object.keys(flat).sort();
      expect(keys, `${code} keys should match en.json`).toEqual(enKeys);
      for (const key of enKeys) {
        expect(flat[key]!.trim().length, `${code}:${key} should be non-empty`).toBeGreaterThan(0);
        expect(
          extractPlaceholders(flat[key]!),
          `${code}:${key} placeholders should match en.json`
        ).toEqual(extractPlaceholders(enFlat[key]!));
      }
    }
  });

  it("interpolates placeholders and selects Intl.PluralRules _one/_other variants", () => {
    expect(translate("en", "hero.agePill", { age: 24 })).toBe("Updated 24 min ago");
    expect(translate("en", "feedback.availableTripsTitle", { count: 1 })).toBe(
      "1 saved trip available"
    );
    expect(translate("en", "feedback.availableTripsTitle", { count: 3 })).toBe(
      "3 saved trips available"
    );
    expect(translate("hi", "feedback.availableTripsTitle", { count: 1 })).toContain("1");
    expect(translate("hi", "feedback.availableTripsTitle", { count: 3 })).toContain("3");
  });

  it("falls back to English on missing keys and never renders raw keys", () => {
    expect(translate("hi", "does.not.exist")).toBe("");
    expect(translate("kn", "hero.agePill", { age: 5 })).toContain("5");
  });

  it("handles missing interpolation placeholders cleanly without crashing", () => {
    expect(translate("en", "hero.agePill", {})).toBe("Updated  min ago");
  });

  it("persists locale safely even when localStorage throws and syncs <html lang>", () => {
    const fakeDocument = {
      documentElement: { lang: "en" },
      title: ""
    };
    const fakeWindow = {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        }
      }
    };
    vi.stubGlobal("document", fakeDocument);
    vi.stubGlobal("window", fakeWindow);

    expect(() => setLocale("kn")).not.toThrow();
    expect(getLocale()).toBe("kn");
    expect(fakeDocument.documentElement.lang).toBe("kn");
    expect(fakeDocument.title).toContain("Fog Mode");
    expect(LOCALE_STORAGE_KEY).toBe("fog-mode.locale");
    vi.unstubAllGlobals();
  });

  it("formats IST times and numbers using Latin digits by default", () => {
    expect(USE_LATIN_DIGITS).toBe(true);
    expect(formatIstTime("2026-12-17T06:51:00+05:30", "en")).toBe("06:51 IST");
    expect(formatIstTime("2026-12-17T06:51:00+05:30", "hi")).toBe("06:51 IST");
    expect(formatNumber(42, "kn")).toBe("42");
  });

  it("localizes known real and fictional fixture stations and passes custom names through", () => {
    expect(localizeStationName("Mysuru Junction", "en")).toBe("Mysuru Junction");
    expect(localizeStationName("Mysuru Junction", "kn")).toBe("ಮೈಸೂರು ಜಂಕ್ಷನ್");
    expect(localizeStationName("Frostwick Junction", "hi")).toBe("फ़्रॉस्टविक जंक्शन");
    expect(localizeStationName("Custom Halt", "hi")).toBe("Custom Halt");
  });

  it("renders main screens in every locale without raw keys or crashes", () => {
    const rawKeyPattern = /\b(meta|nav|brand|hero|risk|fallback|transfer|simulator|alerts|feedback|modal|validation|specimen|methodology)\.[a-zA-Z0-9_]+/;

    for (const locale of SUPPORTED_LOCALES) {
      resetLocaleForTests(locale.code);

      const shellHtml = renderToStaticMarkup(
        <AppShell
          navItems={[
            { id: "preview", label: translate(locale.code, "nav.overview") },
            { id: "specimen", label: translate(locale.code, "nav.specimen") },
            { id: "methodology", label: translate(locale.code, "nav.methodology") }
          ]}
          activeNavId="preview"
          onSelectNav={() => {}}
          dataMode="DEMO_SIMULATED"
        >
          <ConnectionPreview
            heroStage="ready"
            session={makeController({ activeTab: "transfer" })}
          />
        </AppShell>
      );

      const alertsHtml = renderToStaticMarkup(
        <ConnectionPreview
          heroStage="ready"
          session={makeController({ activeTab: "alerts" })}
        />
      );

      const modalHtml = renderToStaticMarkup(
        <JourneyCreatorModal
          open={true}
          hasActiveTrip={true}
          activeJourney={SAMPLE_JOURNEY}
          scenarios={SAMPLE_SCENARIOS}
          creating={false}
          serverError={null}
          onClose={() => {}}
          onSubmitPayload={async () => true}
        />
      );

      const specimenHtml = renderToStaticMarkup(<DesignSpecimen showBackdrop={false} />);

      for (const html of [shellHtml, alertsHtml, modalHtml, specimenHtml]) {
        expect(html).not.toMatch(rawKeyPattern);
        expect(html).not.toContain("NaN");
      }

      // Demo transparency tag must remain visible in every locale.
      expect(shellHtml).toContain("DEMO_SIMULATED");
    }
  });

  it("distinguishes LIVE_RAILKIT, LIVE, and DEMO_SIMULATED data-source labels cleanly", () => {
    expect(
      localizeDataSourceLabel({ mode: "LIVE_RAILKIT", label: "RailKit" }, "en")
    ).toBe("Live data · RailKit running status");
    expect(
      localizeDataSourceLabel({ mode: "LIVE", label: "Live" }, "en")
    ).toBe("Live train data");
    expect(
      localizeDataSourceLabel({ mode: "DEMO_SIMULATED", label: "Demo" }, "en")
    ).toBe("Demo data, not live railway information.");

    const liveShellHtml = renderToStaticMarkup(
      <AppShell
        navItems={[{ id: "plan", label: "Change route" }]}
        activeNavId="plan"
        onSelectNav={() => {}}
        dataMode="LIVE_RAILKIT"
      >
        <div>Content</div>
      </AppShell>
    );
    expect(liveShellHtml).toContain("Live data · RailKit running status");
    expect(liveShellHtml).toContain('data-live="true"');
  });

  it("never renders double plus signs for signed backup train slack in any locale", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const bandText = translate(locale.code, "fallback.bandSlack", { slack: "+42" });
      const figureText = translate(locale.code, "fallback.figure", {
        serviceId: "FM-272",
        slack: "+42"
      });
      expect(bandText).toContain("+42");
      expect(bandText).not.toContain("++");
      expect(figureText).toContain("+42");
      expect(figureText).not.toContain("++");
    }
  });
});
