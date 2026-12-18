import { useState, type CSSProperties } from "react";
import { STATIC_PREVIEW_SAMPLE } from "../data/staticPreview";
import type { TripSessionController } from "../hooks/useTripSession";
import { getApiConfiguration } from "../lib/fogModeApi";
import { formatIndianDateTime, formatIndianTime } from "../lib/journeyForm";
import { useAnimatedNumber } from "../lib/motion";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Panel } from "./Card";
import { Dropdown } from "./Dropdown";
import { EmptyState, ErrorState, LoadingState } from "./FeedbackStates";
import { Input } from "./FormControls";
import { JourneyCreatorModal } from "./JourneyCreatorModal";
import { PixelChaiCup, PixelSnowCap } from "./PixelArtAccents";
import { RevealOnScroll } from "./RevealOnScroll";
import { StatusIndicator } from "./StatusIndicator";
import { WinterLandscape } from "./WinterLandscape";

export interface ConnectionPreviewProps {
  readonly heroStage?: "waiting" | "ready";
  readonly session: TripSessionController;
  readonly renderBackdrop?: boolean;
  readonly onOpenSpecimen: () => void;
  readonly onOpenMethodology: () => void;
}

interface SimulationPresetOption {
  readonly id: string;
  readonly label: string;
  readonly tag: string;
  readonly delayMin: number;
  readonly feedAgeMin: number;
}

const SIMULATION_PRESETS: readonly SimulationPresetOption[] = [
  { id: "safe-clear", label: "Clear Morning (0m delay · fresh)", tag: "SAFE", delayMin: 0, feedAgeMin: 1 },
  { id: "at-risk-stale", label: "Winter Fog & Stale Feed (3m · 24m old)", tag: "AT_RISK", delayMin: 3, feedAgeMin: 24 },
  { id: "missed-heavy", label: "Heavy Fog Disruption (18m · 6m old)", tag: "MISSED", delayMin: 18, feedAgeMin: 6 },
  { id: "recover-safe", label: "Recovery Window (1m · fresh)", tag: "RECOVERY", delayMin: 1, feedAgeMin: 1 }
];

export function ConnectionPreview({
  heroStage = "ready",
  session,
  onOpenSpecimen,
  onOpenMethodology
}: ConnectionPreviewProps): React.JSX.Element {
  const apiConfig = getApiConfiguration();
  const activeJourney = session.activeTrip?.journey ?? STATIC_PREVIEW_SAMPLE.journey;
  const activeEval = session.activeTrip?.assessment ?? STATIC_PREVIEW_SAMPLE.evaluation;
  const activeDelayMin =
    session.activeTrip?.currentDelayMin ?? STATIC_PREVIEW_SAMPLE.journey.leg1.estimatedDelayMin;

  const {
    activeTab,
    activeTrip,
    activeTripId,
    alerts,
    backendOnline,
    creatingTrip,
    delayInput,
    feedAgeInput,
    hydrationStatus,
    lastDeduplicated,
    lastError,
    lastMonitorResult,
    monitorBusy,
    monitorError,
    monitorFeedback,
    newAlertIds,
    offlineMode,
    recoveryNotice,
    scenarios,
    selectedPresetId,
    simBusy,
    simError,
    simFeedback,
    staleRecoveryNotice,
    trips
  } = session;

  // Modal visibility state (form state & validation live inside JourneyCreatorModal)
  const [customModalOpen, setCustomModalOpen] = useState<boolean>(false);

  const { margins, nextFeasibleService, dataSource } = activeEval;

  // Smooth animated numerical readouts on backend state changes
  const animTransferNeeded = useAnimatedNumber(margins.transferNeededMin);
  const animSlack = useAnimatedNumber(margins.slackMin);
  const animWorstCase = useAnimatedNumber(margins.worstCaseSlackMin);
  const animDelay = useAnimatedNumber(activeDelayMin);
  const animDataAge = useAnimatedNumber(margins.dataAgeMin);
  const animUncertainty = useAnimatedNumber(margins.uncertaintyMin);

  const handleSelectPreset = (id: string) => {
    session.setSelectedPresetId(id);
    const found = SIMULATION_PRESETS.find((p) => p.id === id);
    if (!found) {
      return;
    }
    session.setDelayInput(String(found.delayMin));
    session.setFeedAgeInput(String(found.feedAgeMin));
    void session.runSimulation(found.delayMin, found.feedAgeMin);
  };

  const handleOpenCustomModal = () => {
    session.clearCreateError();
    setCustomModalOpen(true);
  };

  return (
    <div className="fm-hero-animate" data-stage={heroStage}>
      <div className="fm-container fm-sky-band__inner">
        <div className="fm-hero-grid">
          {/* LEFT COLUMN: Seasonal label, route headline, summary bar, CTA */}
          <div className="fm-hero-lead">
            <div
              className="fm-pill-row fm-stagger-hero"
              style={{ "--fm-stagger": 0 } as CSSProperties}
            >
              <span className="fm-sky-pill">{dataSource.mode}</span>
              <span className="fm-sky-pill fm-sky-pill--chai">
                {activeTrip
                  ? activeTrip.active
                    ? `ACTIVE SESSION · ${activeTrip.tripId.slice(0, 8)}`
                    : `ARCHIVED JOURNEY · ${activeTrip.tripId.slice(0, 8)}`
                  : STATIC_PREVIEW_SAMPLE.seasonNote}
              </span>
              {offlineMode ? (
                <span className="fm-sky-pill fm-sky-pill--chai">
                  OFFLINE · READ-ONLY (503)
                </span>
              ) : null}
              <span className="fm-sky-pill tabular-nums">
                AGE {animDataAge} MIN
              </span>
            </div>

            <div
              className="fm-headline-block fm-stagger-hero"
              style={{ "--fm-stagger": 1 } as CSSProperties}
            >
              <h1 id="hero-route-heading" className="fm-hero-display">
                {activeJourney.leg1.origin} →
                <br />
                {activeJourney.leg1.destination} →
                <br />
                {activeJourney.leg2.destination}
              </h1>
            </div>

              <p
                className="fm-hero-eyebrow fm-stagger-hero"
                style={{ "--fm-stagger": 2 } as CSSProperties}
              >
                {offlineMode
                  ? activeTrip
                    ? `${dataSource.label} · OFFLINE READ-ONLY (PRESERVED LAST EVALUATION)`
                    : "BACKEND OFFLINE (503) · STATIC ILLUSTRATIVE PREVIEW ONLY"
                  : activeTrip
                    ? activeTrip.active
                      ? `${dataSource.label} · RESTORED BACKEND SESSION`
                      : `${dataSource.label} · ARCHIVED EXPIRED JOURNEY (NO LONGER MONITORED)`
                    : `${dataSource.label} · STATIC ILLUSTRATIVE PREVIEW (NO ACTIVE TRIP)`}
              </p>

            <p
              className="fm-hero-summary fm-stagger-hero"
              style={{ "--fm-stagger": 3 } as CSSProperties}
            >
              <strong>{activeJourney.leg1.lineName}</strong> carries an estimated{" "}
              <strong className="tabular-nums">+{animDelay} min</strong> winter fog
              delay with <strong className="tabular-nums">{animDataAge}-minute-old</strong>{" "}
              telemetry, leaving{" "}
              <strong className="tabular-nums">{animWorstCase} min</strong> worst-case
              slack before {activeJourney.leg2.lineName}.
            </p>

            <div
              className="fm-snow-card-wrap fm-stagger-hero"
              style={{ "--fm-stagger": 4 } as CSSProperties}
            >
              <PixelSnowCap className="fm-card-snowcap fm-card-snowcap--right" />
              <div className="fm-facts-card">
                <div className="fm-facts-bar">
                  <div className="fm-fact-cell">
                    <span className="fm-fact-cell__label">Transfer Needed</span>
                    <span className="fm-fact-cell__value tabular-nums">
                      {animTransferNeeded} min
                    </span>
                    <span className="fm-fact-cell__sub tabular-nums">
                      {margins.userBufferMin}m + {margins.platformBufferMin}m ({margins.platformRelation})
                    </span>
                  </div>
                  <div className="fm-fact-cell">
                    <span className="fm-fact-cell__label">Nominal Slack</span>
                    <span className="fm-fact-cell__value tabular-nums">
                      {animSlack >= 0 ? `+${animSlack}` : animSlack} min
                    </span>
                    <span className="fm-fact-cell__sub tabular-nums">
                      Dep {formatIndianTime(activeJourney.leg2.scheduledTime)}
                    </span>
                  </div>
                  <div className="fm-fact-cell">
                    <span className="fm-fact-cell__label">Worst-Case Slack</span>
                    <span className="fm-fact-cell__value tabular-nums">
                      {animWorstCase >= 0 ? `+${animWorstCase}` : animWorstCase} min
                    </span>
                    <span className="fm-fact-cell__sub tabular-nums">
                      ±{animUncertainty} min band
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div
              className="fm-hero-actions fm-stagger-hero"
              style={{ "--fm-stagger": 5 } as CSSProperties}
            >
              <a
                className="fm-btn fm-btn--primary"
                href="#transfer-details"
                onClick={(event) => {
                  event.preventDefault();
                  session.setActiveTab("alerts");
                  document.getElementById("transfer-details")?.scrollIntoView({
                    behavior: "smooth"
                  });
                }}
              >
                Simulate Delay &amp; Risk →
              </a>
              <button
                type="button"
                className="fm-text-action"
                onClick={handleOpenCustomModal}
              >
                Customize Route
              </button>
              <button
                type="button"
                className="fm-text-action"
                onClick={onOpenMethodology}
              >
                How uncertainty works ↓
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: Snow-capped Verdict & Next Feasible Service panels */}
          <div className="fm-hero-cards">
            <div
              className="fm-snow-card-wrap fm-stagger-hero"
              style={{ "--fm-stagger": 3 } as CSSProperties}
            >
              <PixelSnowCap className="fm-card-snowcap" />
              <PixelChaiCup className="fm-chai-mascot" />
              <div
                className="fm-snow-card fm-snow-card--verdict"
                aria-labelledby="verdict-heading"
                data-risk-state={activeEval.state}
              >
                <div className="fm-inline-cluster">
                  <Badge key={activeEval.state} tone={activeEval.state} />
                  <StatusIndicator
                    tone={dataSource.isStale ? "stale" : "simulated"}
                    label={dataSource.isStale ? "STALE TELEMETRY" : "FRESH TELEMETRY"}
                    detail={`${animDataAge}m old`}
                  />
                  {recoveryNotice ? (
                    <Badge tone="SAFE" label="RECOVERED TO SAFE" />
                  ) : null}
                </div>

                <p className="fm-verdict-figure tabular-nums" id="verdict-heading">
                  {animWorstCase >= 0 ? `+${animWorstCase}` : animWorstCase} min worst-case
                </p>
                <p className="fm-verdict-copy">{activeEval.summary}</p>

                <div className="fm-verdict-meta tabular-nums">
                  <span>Best case: +{margins.bestCaseSlackMin} min</span>
                  <span>·</span>
                  <span>Uncertainty: ±{animUncertainty} min</span>
                  <span>·</span>
                  <span>{dataSource.mode}</span>
                </div>
              </div>
            </div>

            {nextFeasibleService ? (
              <div
                className="fm-snow-card-wrap fm-stagger-hero"
                style={{ "--fm-stagger": 5 } as CSSProperties}
              >
                <PixelSnowCap className="fm-card-snowcap" />
                <div className="fm-snow-card">
                  <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                    <p className="fm-section-kicker">
                      Next Feasible Service · {nextFeasibleService.service.dataMode}
                    </p>
                    {nextFeasibleService.isTentativeDueToStaleData ? (
                      <Badge tone="AT_RISK" label="TENTATIVE · STALE TELEMETRY" />
                    ) : null}
                  </div>
                  <p className="fm-next-figure tabular-nums">
                    {nextFeasibleService.service.serviceId} · +{nextFeasibleService.slackMin} min slack
                  </p>
                  <div className="fm-sub-pills">
                    <div className="fm-sub-pill">
                      <span className="fm-sub-pill__label">
                        {nextFeasibleService.service.lineName}
                      </span>
                      <span className="fm-sub-pill__value tabular-nums">
                        {formatIndianTime(nextFeasibleService.service.scheduledDeparture)} →{" "}
                        {formatIndianTime(nextFeasibleService.service.scheduledArrival)}
                      </span>
                    </div>
                    <div className="fm-sub-pill">
                      <span className="fm-sub-pill__label">Destination · Transfer</span>
                      <span className="fm-sub-pill__value">
                        {nextFeasibleService.service.destination} (Plat{" "}
                        {nextFeasibleService.service.platform ?? "TBD"}) ·{" "}
                        {nextFeasibleService.transferNeededMin}m req
                      </span>
                    </div>
                  </div>
                  <p className="fm-verdict-copy" style={{ marginTop: "0.5rem" }}>
                    {nextFeasibleService.reason}
                  </p>
                  {nextFeasibleService.isTentativeDueToStaleData ? (
                    <p className="fm-fallback-warning">
                      Tentative fallback due to stale telemetry: uncertainty exceeds nominal slack — do not treat as guaranteed.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div
                className="fm-snow-card-wrap fm-stagger-hero"
                style={{ "--fm-stagger": 5 } as CSSProperties}
              >
                <PixelSnowCap className="fm-card-snowcap" />
                <div className="fm-snow-card">
                  <p className="fm-section-kicker">
                    Next Feasible Service · {dataSource.mode}
                  </p>
                  <p className="fm-next-figure">No feasible backup service</p>
                  <p className="fm-verdict-copy">
                    No later service in the DEMO_SIMULATED timetable fixture departs after
                    predicted arrival plus required transfer time for{" "}
                    {activeJourney.leg2.origin} → {activeJourney.leg2.destination}; Fog Mode
                    never invents fallback trains.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <WinterLandscape />

      {/* ================================================================
          LOWER EDITORIAL SECTIONS (Pure white canvas + interactive dispatch)
         ================================================================ */}
      <section
        id="transfer-details"
        className="fm-editorial-band"
        aria-label="Journey breakdown, risk simulator, and alert history"
      >
        <div className="fm-subnav-bar">
          <div className="fm-container fm-subnav-inner">
            <button
              type="button"
              className="fm-subnav-tab"
              aria-pressed={activeTab === "transfer"}
              onClick={() => session.setActiveTab("transfer")}
            >
              Transfer &amp; Explainability
            </button>
            <button
              type="button"
              className="fm-subnav-tab"
              aria-pressed={activeTab === "alerts"}
              onClick={() => session.setActiveTab("alerts")}
            >
              Alert Deduplication &amp; Simulator
            </button>
            <button
              type="button"
              className="fm-subnav-tab"
              onClick={onOpenSpecimen}
            >
              Component Specimen
            </button>
          </div>
        </div>

        <div className="fm-container fm-editorial-content">
          {hydrationStatus === "loading" ? (
            <div style={{ marginBottom: "1rem" }}>
              <LoadingState
                label={
                  apiConfig.isRemote
                    ? "Restoring active trip session from AWS backend..."
                    : "Restoring active trip session from local backend..."
                }
              />
            </div>
          ) : staleRecoveryNotice ? (
            <div style={{ marginBottom: "1rem" }}>
              <ErrorState
                title="Saved trip session cleared (404 TRIP_NOT_FOUND)"
                message={staleRecoveryNotice.message}
                retryLabel={creatingTrip ? "Starting new trip…" : "Start New Tracked Trip"}
                retrying={creatingTrip}
                onRetry={() => void session.createDemoTrip()}
              />
            </div>
          ) : lastError && lastError.statusCode === 503 ? (
            <div style={{ marginBottom: "1rem" }}>
              <ErrorState
                title="Backend unreachable · Read-only mode (503)"
                message={
                  activeTrip
                    ? `${lastError.message} Preserving the last known evaluation for trip ${activeTrip.tripId.slice(0, 8)}.`
                    : `${lastError.message} Displaying illustrative static fixtures only — live tracking requires the ${apiConfig.isRemote ? "AWS" : "local"} backend.`
                }
                retryLabel="Reconnect Backend"
                retrying={false}
                onRetry={() => void session.retryLastAction()}
              />
            </div>
          ) : lastError && lastError.statusCode === 504 ? (
            <div style={{ marginBottom: "1rem" }}>
              <ErrorState
                title="Backend request timed out (504)"
                message={lastError.message}
                retryLabel={lastError.actionLabel}
                retrying={simBusy || monitorBusy}
                onRetry={() => void session.retryLastAction()}
              />
            </div>
          ) : lastError ? (
            <div style={{ marginBottom: "1rem" }}>
              <ErrorState
                title={`Backend request failed (${lastError.statusCode} ${lastError.code})`}
                message={
                  activeTrip
                    ? `${lastError.message} Preserving the last known evaluation for trip ${activeTrip.tripId.slice(0, 8)}.`
                    : lastError.message
                }
                retryLabel={lastError.actionLabel}
                retrying={simBusy || monitorBusy || creatingTrip}
                onRetry={() => void session.retryLastAction()}
              />
            </div>
          ) : !activeTrip && backendOnline ? (
            <div style={{ marginBottom: "1rem" }}>
              {trips.length === 0 ? (
                <EmptyState
                  title="No active tracked trips on backend"
                  description={
                    apiConfig.isRemote
                      ? "No active trips are currently stored on the AWS backend. The hero above displays static illustrative DEMO_SIMULATED data until you start a tracked trip."
                      : "No trips are currently stored in the local backend. The hero above displays static illustrative DEMO_SIMULATED data until you start a tracked trip."
                  }
                  actionLabel={creatingTrip ? "Starting tracked trip…" : "Start Demo Tracked Trip"}
                  onAction={() => void session.createDemoTrip()}
                />
              ) : (
                <EmptyState
                  title={`${trips.length} tracked ${trips.length === 1 ? "trip" : "trips"} available on backend`}
                  description="Select an existing backend trip to restore its evaluation and alert history, or start a new demo connection."
                  actionLabel={`Restore Trip (${trips[0]!.tripId.slice(0, 8)})`}
                  onAction={() => void session.selectTrip(trips[0]!.tripId)}
                />
              )}
            </div>
          ) : null}

          {activeTrip && !activeTrip.active ? (
            <div style={{ marginBottom: "1rem" }} role="status">
              <Panel tone="icy">
                <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                  <div className="fm-inline-cluster">
                    <Badge tone="NEUTRAL" label="ARCHIVED · EXPIRED" />
                    <strong>Historical journey no longer actively monitored</strong>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={creatingTrip}
                    onClick={() => void session.createDemoTrip()}
                  >
                    Start Current-Time Demo Trip
                  </Button>
                </div>
                <p className="fm-editorial-copy" style={{ marginTop: "0.5rem" }}>
                  Trip {activeTrip.tripId.slice(0, 8)} has passed its departure monitoring window and
                  was archived by the monitor (<code>active: false</code>). Historical assessment and
                  alert history remain visible below for review.
                </p>
              </Panel>
            </div>
          ) : null}

          {activeTab === "transfer" ? (
            <RevealOnScroll key="tab-transfer" className="fm-tab-panel">
              <div className="fm-dispatch-frame" data-state={activeEval.state}>
                <div className="fm-dispatch-frame__bar">
                  <span>
                    {activeEval.state} · TWO-LEG TRANSFER AT{" "}
                    {activeJourney.leg1.destination.toUpperCase()}
                  </span>
                  <span className="tabular-nums">
                    {dataSource.mode} · {animDataAge} MIN OLD
                  </span>
                </div>

                <div className="fm-dispatch-frame__grid">
                  <div className="fm-dispatch-frame__lead">
                    <h2 className="fm-editorial-title">
                      {activeEval.state === "SAFE"
                        ? "Connection looks feasible under current bounds."
                        : activeEval.state === "MISSED"
                          ? "Connection projected as missed."
                          : "Why this connection is at risk."}
                    </h2>
                    <p className="fm-editorial-copy">
                      Your <strong>{activeJourney.leg1.lineName}</strong> ({activeJourney.leg1.serviceId}) from{" "}
                      <strong>{activeJourney.leg1.origin}</strong> arrives at{" "}
                      <strong>{activeJourney.leg1.destination}</strong> at{" "}
                      <span className="tabular-nums">{formatIndianTime(margins.predictedArrival1)}</span>{" "}
                      with a <span className="tabular-nums">+{animDelay} min</span>{" "}
                      simulated delay. Switching to{" "}
                      <strong>{activeJourney.leg2.lineName}</strong> ({activeJourney.leg2.serviceId}) for{" "}
                      <strong>{activeJourney.leg2.destination}</strong> leaves{" "}
                      <span className="tabular-nums">{animSlack} min</span> nominal slack and{" "}
                      <span className="tabular-nums">{animWorstCase} min</span> worst-case margin
                      under <span className="tabular-nums">±{animUncertainty} min</span> uncertainty.
                    </p>

                    <div className="fm-leg-summary-strip">
                      <RevealOnScroll staggerIndex={0} className="fm-leg-row">
                        <span className="fm-leg-row__tag">LEG 1 · {activeJourney.leg1.serviceId}</span>
                        <span className="fm-leg-row__route">
                          {activeJourney.leg1.origin} → {activeJourney.leg1.destination}
                        </span>
                        <span className="fm-leg-row__meta tabular-nums">
                          {activeJourney.leg1.lineName} · Sched {formatIndianTime(activeJourney.leg1.scheduledTime)} · Pred{" "}
                          {formatIndianTime(margins.predictedArrival1)} · Plat {activeJourney.leg1.platform ?? "TBD"}
                        </span>
                      </RevealOnScroll>
                      <RevealOnScroll staggerIndex={1} className="fm-leg-row">
                        <span className="fm-leg-row__tag">
                          TRANSFER HUB · {activeJourney.leg1.destination}
                        </span>
                        <span className="fm-leg-row__meta tabular-nums">
                          {animTransferNeeded} min required ({margins.platformRelation} platform rule)
                        </span>
                      </RevealOnScroll>
                      <RevealOnScroll staggerIndex={2} className="fm-leg-row">
                        <span className="fm-leg-row__tag">LEG 2 · {activeJourney.leg2.serviceId}</span>
                        <span className="fm-leg-row__route">
                          {activeJourney.leg2.origin} → {activeJourney.leg2.destination}
                        </span>
                        <span className="fm-leg-row__meta tabular-nums">
                          {activeJourney.leg2.lineName} · Dep {formatIndianTime(activeJourney.leg2.scheduledTime)} ·{" "}
                          Plat {activeJourney.leg2.platform ?? "TBD"}
                        </span>
                      </RevealOnScroll>
                    </div>

                    <div className="fm-inline-cluster">
                      <Button variant="primary" size="sm" onClick={() => session.setActiveTab("alerts")}>
                        Run Delay &amp; Telemetry Simulator →
                      </Button>
                      <Button variant="secondary" size="sm" onClick={onOpenSpecimen}>
                        Inspect UI Component Specimen
                      </Button>
                    </div>
                  </div>

                  <ol className="fm-numbered-list">
                    {activeEval.reasons.map((reason, index) => (
                      <li
                        key={reason.code}
                        className="fm-numbered-item fm-tab-panel"
                        style={{ animationDelay: `${index * 65}ms` }}
                      >
                        <span className="fm-numbered-item__num tabular-nums">
                          0{index + 1}
                        </span>
                        <div>
                          <p className="fm-numbered-item__title">{reason.title}</p>
                          <p className="fm-numbered-item__detail">{reason.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </RevealOnScroll>
          ) : (
            <div key="tab-alerts" className="fm-tab-panel">
              <div className="fm-dispatch-frame" data-state={activeEval.state}>
                <div className="fm-dispatch-frame__bar">
                  <span>
                    ALERT ENGINE &amp; BACKEND SIMULATOR ·{" "}
                    {activeTripId ? `TRIP ${activeTripId.slice(0, 8)}` : "NO ACTIVE TRIP"}
                  </span>
                  <span>
                    {offlineMode
                      ? "OFFLINE · READ-ONLY (503)"
                      : backendOnline
                        ? apiConfig.isRemote
                          ? "AWS BACKEND CONNECTED"
                          : "BACKEND CONNECTED (/api)"
                        : apiConfig.isRemote
                          ? "AWS BACKEND DISCONNECTED"
                          : "REQUIRES LOCAL BACKEND :3001"}{" "}
                    · {dataSource.mode}
                  </span>
                </div>

                <div className="fm-dispatch-frame__grid">
                  <div className="fm-dispatch-frame__lead">
                    <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                      <h2 className="fm-editorial-title">
                        Simulate delay &amp; verify idempotent alerts
                      </h2>
                      <Dropdown
                        label="Load Preset Scenario"
                        selectedId={selectedPresetId}
                        options={SIMULATION_PRESETS}
                        onSelect={handleSelectPreset}
                      />
                    </div>
                    <p className="fm-editorial-copy">
                      Every simulation dispatches a real request to{" "}
                      <code>POST /trips/:tripId/simulate</code> and waits for verified
                      backend output before animating state transitions or recording alert transitions.
                    </p>

                    <div className="fm-sim-grid">
                      <Input
                        label="Leg 1 Delay (minutes)"
                        type="number"
                        min={0}
                        value={delayInput}
                        onChange={(e) => session.setDelayInput(e.target.value)}
                      />
                      <Input
                        label="Telemetry Age (minutes)"
                        type="number"
                        min={0}
                        value={feedAgeInput}
                        onChange={(e) => session.setFeedAgeInput(e.target.value)}
                      />
                    </div>

                    {simError ? (
                      <ErrorState
                        title="Simulation request failed"
                        message={simError}
                        retryLabel="Retry simulation"
                        retrying={simBusy}
                        onRetry={() => void session.runSimulation()}
                      />
                    ) : null}

                    {monitorError ? (
                      <ErrorState
                        title="Monitor sweep failed"
                        message={monitorError}
                        retryLabel="Retry monitor"
                        retrying={monitorBusy}
                        onRetry={() => void session.runMonitor()}
                      />
                    ) : null}

                    <div className="fm-inline-cluster">
                      <Button
                        variant="primary"
                        loading={simBusy}
                        feedback={simFeedback}
                        onClick={() => void session.runSimulation()}
                      >
                        {simBusy ? "Evaluating with backend…" : "Run Backend Simulation"}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={monitorBusy}
                        feedback={monitorFeedback}
                        onClick={() => void session.runMonitor()}
                      >
                        {monitorBusy ? "Running monitor…" : "Run Monitor Sweep"}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleOpenCustomModal}
                      >
                        Customize Journey
                      </Button>
                      {lastDeduplicated ? (
                        <Badge tone="NEUTRAL" label="DUPLICATE ALERT SUPPRESSED" />
                      ) : null}
                    </div>

                    {lastMonitorResult ? (
                      <p className="fm-field__hint tabular-nums">
                        Monitor evaluated {lastMonitorResult.evaluatedCount} trip(s) ·{" "}
                        {lastMonitorResult.transitionsDetected} transition(s) ·{" "}
                        {lastMonitorResult.alertsRecorded} alert(s) recorded (
                        {lastMonitorResult.duplicatesSuppressed} duplicate(s) suppressed)
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <p className="fm-section-kicker" style={{ marginBottom: "0.75rem" }}>
                      State-Transition Alert Log ({alerts.length})
                    </p>
                    {alerts.length === 0 ? (
                      <ol className="fm-numbered-list">
                        <li className="fm-numbered-item">
                          <span className="fm-numbered-item__num">01</span>
                          <div>
                            <p className="fm-numbered-item__title">SAFE → AT_RISK · AT_RISK → MISSED · RECOVERY</p>
                            <p className="fm-numbered-item__detail">
                              Trigger a simulation preset on the left to observe real backend state
                              transitions, recovery alerts, and duplicate suppression.
                            </p>
                          </div>
                        </li>
                      </ol>
                    ) : (
                      <ul className="fm-alert-list" aria-live="polite">
                        {alerts.map((alert) => {
                          const isFresh = newAlertIds.has(alert.alertId);
                          return (
                            <li
                              key={alert.alertId}
                              className={`fm-alert-card ${isFresh ? "fm-alert-item--new" : ""}`}
                              data-transition={alert.transitionType}
                            >
                              <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                                <strong>{alert.transitionType}</strong>
                                <div className="fm-inline-cluster">
                                  <span className="fm-field__hint tabular-nums">
                                    {formatIndianDateTime(alert.createdAt)}
                                  </span>
                                  <Badge tone={alert.currentState} />
                                </div>
                              </div>
                              <p className="fm-editorial-copy" style={{ marginTop: "0.35rem" }}>
                                {alert.summary}
                              </p>
                              <p className="fm-field__hint tabular-nums" style={{ marginTop: "0.25rem" }}>
                                {alert.previousState} → {alert.currentState} ·{" "}
                                {alert.notificationStatus}: {alert.notificationDetail}
                              </p>
                              <p className="fm-field__hint tabular-nums" style={{ marginTop: "0.15rem" }}>
                                Key: {alert.idempotencyKey}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <RevealOnScroll className="fm-soft-band">
        <div className="fm-container fm-soft-grid">
          <div>
            <p className="fm-section-kicker">Simulated Data Transparency</p>
            <h2 className="fm-editorial-title">
              Built on deterministic fixtures, never fake live feeds.
            </h2>
            <p className="fm-editorial-copy">
              Every service, arrival time, platform assignment, and fallback option in this
              preview is marked <code>{dataSource.mode}</code>. Risk evaluations only animate
              after verified backend responses or explicit static fixture loads.
            </p>
          </div>
          {nextFeasibleService ? (
            <div className="fm-fallback-summary">
              <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                <p className="fm-section-kicker">
                  Recommended Fallback · {nextFeasibleService.service.dataMode}
                </p>
                {nextFeasibleService.isTentativeDueToStaleData ? (
                  <Badge tone="AT_RISK" label="TENTATIVE · STALE TELEMETRY" />
                ) : null}
              </div>
              <p className="fm-leg-route">
                {nextFeasibleService.service.serviceId} · {nextFeasibleService.service.lineName}
              </p>
              <p className="fm-editorial-copy" style={{ marginTop: "0.375rem" }}>
                {nextFeasibleService.service.origin} → {nextFeasibleService.service.destination} ·{" "}
                <span className="tabular-nums">
                  {formatIndianTime(nextFeasibleService.service.scheduledDeparture)} →{" "}
                  {formatIndianTime(nextFeasibleService.service.scheduledArrival)}
                </span>{" "}
                (Platform {nextFeasibleService.service.platform ?? "TBD"}) ·{" "}
                <strong className="tabular-nums">+{nextFeasibleService.slackMin} min slack</strong>
              </p>
              <p className="fm-field__hint" style={{ marginTop: "0.35rem" }}>
                {nextFeasibleService.reason}
              </p>
              {nextFeasibleService.isTentativeDueToStaleData ? (
                <p className="fm-fallback-warning">
                  Tentative fallback due to stale telemetry: uncertainty exceeds nominal slack — verify live station boards before relying on this backup.
                </p>
              ) : null}
            </div>
          ) : (
            <div className="fm-fallback-summary">
              <p className="fm-section-kicker">
                Recommended Fallback · {dataSource.mode}
              </p>
              <p className="fm-leg-route">No feasible backup service available</p>
              <p className="fm-editorial-copy" style={{ marginTop: "0.375rem" }}>
                No later train in the DEMO_SIMULATED timetable fixture departs after predicted
                arrival plus required transfer time for {activeJourney.leg2.origin} →{" "}
                {activeJourney.leg2.destination}.
              </p>
            </div>
          )}
        </div>
      </RevealOnScroll>

      <JourneyCreatorModal
        open={customModalOpen}
        hasActiveTrip={activeTrip !== null}
        activeJourney={activeJourney}
        {...(activeTrip?.alertEmail !== undefined
          ? { activeAlertEmail: activeTrip.alertEmail }
          : {})}
        scenarios={scenarios}
        creating={creatingTrip}
        serverError={session.createError}
        onClose={() => setCustomModalOpen(false)}
        onSubmitPayload={async (payload) => {
          const created = await session.createTrackedTrip(payload);
          return created !== null;
        }}
      />
    </div>
  );
}
