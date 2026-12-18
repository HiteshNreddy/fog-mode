import { useCallback, useEffect, useRef, useState } from "react";
import type { DataMode } from "@fog-mode/shared";
import {
  AppShell,
  Button,
  LoadingState,
  SnowfallBackdrop,
  WinterLandscape,
  WinterLoader,
  type NavItem,
  type WinterLoaderResult
} from "./components";
import { ConnectionPreview } from "./components/ConnectionPreview";
import { DemoControlsDrawer } from "./components/DemoControlsDrawer";
import { JourneyPlannerForm } from "./components/JourneyPlannerForm";
import { STATIC_PREVIEW_SAMPLE } from "./data/staticPreview";
import { createTripSessionStore, useTripSession } from "./hooks/useTripSession";
import { formatIndianTime } from "./lib/journeyForm";

const ACTIVE_DATA_MODE: DataMode = "DEMO_SIMULATED";

const NAV_ITEMS: readonly NavItem[] = [
  { id: "plan", label: "Plan" },
  { id: "status", label: "Status" }
];

function readInitialMode(): "plan" | "status" {
  if (typeof window === "undefined") {
    return "plan";
  }
  const hash = window.location.hash.replace(/^#/, "");
  return hash === "status" ? "status" : "plan";
}

export function App(): React.JSX.Element {
  const [viewMode, setViewMode] = useState<"plan" | "status">(() => readInitialMode());
  const [heroStage, setHeroStage] = useState<"waiting" | "ready">(() =>
    typeof window === "undefined" ? "ready" : "waiting"
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dismissedToastId, setDismissedToastId] = useState<string | null>(null);

  const [sessionStore] = useState(() => createTripSessionStore());
  const tripSession = useTripSession(sessionStore);
  const autoRoutedRef = useRef<boolean>(false);

  useEffect(() => {
    void sessionStore.bootstrap();
  }, [sessionStore]);

  const switchMode = useCallback((next: "plan" | "status", pushHistory = true) => {
    setViewMode(next);
    if (pushHistory && typeof window !== "undefined") {
      window.history.pushState({ viewMode: next }, "", `#${next}`);
    }
  }, []);

  // If bootstrap restores an existing active trip and no explicit #plan hash was set, show the result
  useEffect(() => {
    if (autoRoutedRef.current || !tripSession.activeTrip) {
      return;
    }
    autoRoutedRef.current = true;
    const hash = typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : "";
    if (hash !== "plan") {
      setViewMode("status");
    }
  }, [tripSession.activeTrip]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const onPopState = () => {
      setViewMode(readInitialMode());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleLoaderComplete = useCallback(
    (result: WinterLoaderResult) => {
      setHeroStage("ready");
      if (result.backendOnline && sessionStore.getSnapshot().offlineMode) {
        void sessionStore.bootstrap();
      }
    },
    [sessionStore]
  );

  const activeJourney = tripSession.activeTrip?.journey ?? STATIC_PREVIEW_SAMPLE.journey;
  const activeEval = tripSession.activeTrip?.assessment ?? STATIC_PREVIEW_SAMPLE.evaluation;
  const activeDataMode: DataMode =
    tripSession.activeTrip?.assessment.dataSource.mode ?? ACTIVE_DATA_MODE;
  const showResult = viewMode === "status";

  // Stepper step: 1 = Plan, 2 = Check, 3 = Backup
  const currentStep = !showResult
    ? 1
    : activeEval.state === "MISSED" || activeEval.nextFeasibleService !== null
      ? activeEval.state === "SAFE"
        ? 2
        : 3
      : 2;

  const latestToastAlert =
    tripSession.alerts.find(
      (a) => tripSession.newAlertIds.has(a.alertId) && a.alertId !== dismissedToastId
    ) ?? null;

  return (
    <>
      <WinterLoader onComplete={handleLoaderComplete} />

      <AppShell
        navItems={NAV_ITEMS}
        activeNavId={viewMode}
        onSelectNav={(id) => switchMode(id === "status" ? "status" : "plan", true)}
        dataMode={activeDataMode}
        onOpenDemoDrawer={() => setDrawerOpen(true)}
      >
        <div className="fm-persistent-sky-host" data-view="compact-hero">
          <div className="fm-fog-drift" aria-hidden="true" />
          <div className="fm-persistent-snow-frame">
            <SnowfallBackdrop />
          </div>

          {/* Focused 45vh / 35vh Hero with tight train crop */}
          <section className="fm-hero-scene" aria-labelledby="hero-scene-heading">
            <div className="fm-container fm-hero-scene__inner">
              <div className="fm-hero-scene__copy">
                <h1 id="hero-scene-heading" className="fm-hero-display">
                  Will the fog let you make it?
                </h1>
                <p className="fm-hero-summary">
                  Check your two-train transfer margin and backup options in seconds.
                </p>

                {/* Compact 3-step stepper */}
                <ol className="fm-stepper" aria-label="Trip check steps">
                  <li className="fm-stepper__item" data-active={currentStep === 1 ? "true" : "false"}>
                    <span className="fm-stepper__icon" aria-hidden="true">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </span>
                    <span>Plan</span>
                  </li>
                  <li className="fm-stepper__sep" aria-hidden="true">→</li>
                  <li className="fm-stepper__item" data-active={currentStep === 2 ? "true" : "false"}>
                    <span className="fm-stepper__icon" aria-hidden="true">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <path d="m9 12 2 2 4-4" />
                      </svg>
                    </span>
                    <span>Check</span>
                  </li>
                  <li className="fm-stepper__sep" aria-hidden="true">→</li>
                  <li className="fm-stepper__item" data-active={currentStep === 3 ? "true" : "false"}>
                    <span className="fm-stepper__icon" aria-hidden="true">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="4" y="3" width="16" height="14" rx="2" />
                        <path d="M4 11h16M8 19l-2 3M16 19l2 3" />
                      </svg>
                    </span>
                    <span>Backup</span>
                  </li>
                </ol>
              </div>
            </div>

            <div className="fm-hero-scene__train">
              <div className="fm-train-headlight-glow" aria-hidden="true" />
              <WinterLandscape />
            </div>
          </section>
        </div>

        {/* Overlapping Main Card Scene */}
        <div className="fm-editorial-band fm-overlap-band">
          <div className="fm-container fm-overlap-sheet">
            {!showResult ? (
              <div className="fm-main-card">
                <JourneyPlannerForm
                  active={viewMode === "plan"}
                  hasActiveTrip={tripSession.activeTrip !== null}
                  activeJourney={activeJourney}
                  {...(tripSession.activeTrip?.alertEmail !== undefined
                    ? { activeAlertEmail: tripSession.activeTrip.alertEmail }
                    : {})}
                  scenarios={tripSession.scenarios}
                  creating={tripSession.creatingTrip}
                  serverError={tripSession.createError}
                  {...(tripSession.activeTrip
                    ? {
                        onCancel: () => switchMode("status", true),
                        cancelLabel: "View current result"
                      }
                    : {})}
                  onSubmitPayload={async (payload) => {
                    const created = await tripSession.createTrackedTrip(payload);
                    if (created !== null) {
                      switchMode("status", true);
                      return true;
                    }
                    return false;
                  }}
                />
              </div>
            ) : (
              <div className="fm-stack">
                {/* Collapsed Route Summary Bar with Edit button */}
                <div className="fm-summary-bar" role="region" aria-label="Selected route summary">
                  <div className="fm-summary-bar__route">
                    <span className="fm-summary-bar__stops">
                      {activeJourney.leg1.origin} → {activeJourney.leg1.destination} →{" "}
                      {activeJourney.leg2.destination}
                    </span>
                    <span className="fm-summary-bar__meta fm-mono-data">
                      {activeJourney.leg1.serviceId} ({formatIndianTime(activeJourney.leg1.scheduledTime)}) →{" "}
                      {activeJourney.leg2.serviceId} ({formatIndianTime(activeJourney.leg2.scheduledTime)})
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      tripSession.clearCreateError();
                      switchMode("plan", true);
                    }}
                  >
                    Edit
                  </Button>
                </div>

                {tripSession.creatingTrip ? (
                  <LoadingState label="Checking fog conditions..." />
                ) : (
                  <ConnectionPreview
                    heroStage={heroStage}
                    session={tripSession}
                    onOpenPlanTrip={() => {
                      tripSession.clearCreateError();
                      switchMode("plan", true);
                    }}
                    onOpenDemoDrawer={() => setDrawerOpen(true)}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </AppShell>

      {/* Floating Demo Controls Button (bottom right) */}
      <button
        type="button"
        className="fm-fab-demo"
        onClick={() => setDrawerOpen(true)}
        aria-label="Open Demo controls"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="4" y1="21" x2="4" y2="14" />
          <line x1="4" y1="10" x2="4" y2="3" />
          <line x1="12" y1="21" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12" y2="3" />
          <line x1="20" y1="21" x2="20" y2="16" />
          <line x1="20" y1="12" x2="20" y2="3" />
          <line x1="1" y1="14" x2="7" y2="14" />
          <line x1="9" y1="8" x2="15" y2="8" />
          <line x1="17" y1="16" x2="23" y2="16" />
        </svg>
        <span>Demo controls</span>
      </button>

      {/* Alert Toast */}
      {latestToastAlert ? (
        <div className="fm-toast" role="status" aria-live="polite">
          <div>
            <strong>
              Status changed: {latestToastAlert.previousState} → {latestToastAlert.currentState}
            </strong>
            <p className="fm-field__hint">{latestToastAlert.notificationDetail}</p>
          </div>
          <button
            type="button"
            className="fm-text-action"
            onClick={() => setDismissedToastId(latestToastAlert.alertId)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <DemoControlsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        session={tripSession}
      />
    </>
  );
}
