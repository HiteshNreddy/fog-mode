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
import { createTripSessionStore, useTripSession } from "./hooks/useTripSession";
import { formatIstTime, localizeStationName, useI18n } from "./i18n";
import { createRelativeDemoJourney } from "./lib/journeyForm";

const ACTIVE_DATA_MODE: DataMode = "DEMO_SIMULATED";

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
  const [fallbackJourney] = useState(() => createRelativeDemoJourney().journey);
  const tripSession = useTripSession(sessionStore);
  const autoRoutedRef = useRef<boolean>(false);
  const { locale, t } = useI18n();

  const navItems: readonly NavItem[] = [
    { id: "plan", label: t("hero.ctaCustomize") },
    { id: "status", label: t("nav.overview") }
  ];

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

  const activeTrip = tripSession.activeTrip;
  const activeJourney = activeTrip?.journey ?? fallbackJourney;
  const activeEval = activeTrip?.assessment;
  const activeDataMode: DataMode = activeTrip?.assessment.dataSource.mode ?? ACTIVE_DATA_MODE;
  const showResult = viewMode === "status";
  const hasEvaluatedResult = activeTrip !== null && activeEval !== undefined;

  // Stepper step: 1 = Plan, 2 = Check, 3 = Backup
  const currentStep = !showResult || !activeEval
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

  const originLabel = localizeStationName(activeJourney.leg1.origin, locale);
  const transferLabel = localizeStationName(activeJourney.leg1.destination, locale);
  const destLabel = localizeStationName(activeJourney.leg2.destination, locale);

  return (
    <>
      <WinterLoader onComplete={handleLoaderComplete} />

      <AppShell
        navItems={navItems}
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
                  {t("methodology.heading")}
                </h1>
                <p className="fm-hero-summary">
                  {t("methodology.summary")}
                </p>

                {/* Compact 3-step stepper */}
                <ol className="fm-stepper" aria-label={t("planner.stepperAria")}>
                  <li className="fm-stepper__item" data-active={currentStep === 1 ? "true" : "false"}>
                    <span className="fm-stepper__icon" aria-hidden="true">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </span>
                    <span>{t("planner.stepPlan")}</span>
                  </li>
                  <li className="fm-stepper__sep" aria-hidden="true">→</li>
                  <li className="fm-stepper__item" data-active={currentStep === 2 ? "true" : "false"}>
                    <span className="fm-stepper__icon" aria-hidden="true">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <path d="m9 12 2 2 4-4" />
                      </svg>
                    </span>
                    <span>{t("planner.stepCheck")}</span>
                  </li>
                  <li className="fm-stepper__sep" aria-hidden="true">→</li>
                  <li className="fm-stepper__item" data-active={currentStep === 3 ? "true" : "false"}>
                    <span className="fm-stepper__icon" aria-hidden="true">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="4" y="3" width="16" height="14" rx="2" />
                        <path d="M4 11h16M8 19l-2 3M16 19l2 3" />
                      </svg>
                    </span>
                    <span>{t("planner.stepBackup")}</span>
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
                        cancelLabel: t("planner.viewCurrentResult")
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
                {hasEvaluatedResult && activeTrip ? (
                  <div className="fm-summary-bar" role="region" aria-label={t("planner.routeSummaryAria")}>
                    <div className="fm-summary-bar__route">
                      <span className="fm-summary-bar__stops">
                        {originLabel} → {transferLabel} → {destLabel}
                      </span>
                      <span className="fm-summary-bar__meta fm-mono-data">
                        {activeJourney.leg1.serviceId} ({formatIstTime(activeJourney.leg1.scheduledTime, locale)}) →{" "}
                        {activeJourney.leg2.serviceId} ({formatIstTime(activeJourney.leg2.scheduledTime, locale)})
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
                      {t("hero.ctaCustomize")}
                    </Button>
                  </div>
                ) : null}

                {tripSession.creatingTrip ? (
                  <LoadingState label={t("feedback.loadingDefault")} />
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
        aria-label={t("simulator.openControlsAria")}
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
        <span>{t("tabs.alerts")}</span>
      </button>

      {/* Alert Toast */}
      {latestToastAlert ? (
        <div className="fm-toast" role="status" aria-live="polite">
          <div>
            <strong>
              {t(`alerts.transition.${latestToastAlert.transitionType}` as const)}
            </strong>
            <p className="fm-field__hint">
              {t(`alerts.notificationStatus.${latestToastAlert.notificationStatus}` as const)}
            </p>
          </div>
          <button
            type="button"
            className="fm-text-action"
            onClick={() => setDismissedToastId(latestToastAlert.alertId)}
          >
            {t("modal.close")}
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
