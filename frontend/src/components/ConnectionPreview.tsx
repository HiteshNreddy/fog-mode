import { useCallback, useRef, useState, type CSSProperties } from "react";
import type {
  AlertEventRecord,
  EvaluateJourneyResponse,
  JourneyInput,
  ScenarioPreset
} from "@fog-mode/shared";
import { STATIC_PREVIEW_SAMPLE } from "../data/staticPreview";
import {
  createBackendTrip,
  fetchScenarios,
  simulateBackendTrip
} from "../lib/fogModeApi";
import { useAnimatedNumber } from "../lib/motion";
import { Badge } from "./Badge";
import { Button, type ButtonFeedback } from "./Button";
import { Dropdown } from "./Dropdown";
import { ErrorState } from "./FeedbackStates";
import { Input, Select } from "./FormControls";
import { Modal } from "./Modal";
import { PixelChaiCup, PixelSnowCap } from "./PixelArtAccents";
import { RevealOnScroll } from "./RevealOnScroll";
import { StatusIndicator } from "./StatusIndicator";
import { WinterLandscape } from "./WinterLandscape";

function formatLocalClock(iso: string): string {
  return `${iso.slice(11, 16)} IST`;
}

export interface ConnectionPreviewProps {
  readonly heroStage?: "waiting" | "ready";
  readonly backendOnline?: boolean;
  readonly renderBackdrop?: boolean;
  readonly onOpenSpecimen: () => void;
  readonly onOpenMethodology: () => void;
}

type LowerSectionTab = "transfer" | "alerts";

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
  backendOnline = false,
  onOpenSpecimen,
  onOpenMethodology
}: ConnectionPreviewProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<LowerSectionTab>("transfer");

  // Active journey & backend-driven risk assessment (initialized to illustrative static demo)
  const [activeJourney, setActiveJourney] = useState<JourneyInput>(
    STATIC_PREVIEW_SAMPLE.journey
  );
  const [activeEval, setActiveEval] = useState<EvaluateJourneyResponse>(
    STATIC_PREVIEW_SAMPLE.evaluation
  );
  const [activeDelayMin, setActiveDelayMin] = useState<number>(
    STATIC_PREVIEW_SAMPLE.journey.leg1.estimatedDelayMin
  );
  const [backendTripId, setBackendTripId] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<readonly AlertEventRecord[]>([]);
  const [newAlertIds, setNewAlertIds] = useState<ReadonlySet<string>>(() => new Set());
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const [lastDeduplicated, setLastDeduplicated] = useState<boolean>(false);
  const [recoveryNotice, setRecoveryNotice] = useState<boolean>(false);

  // Simulator controls
  const [selectedPresetId, setSelectedPresetId] = useState<string>("at-risk-stale");
  const [delayInput, setDelayInput] = useState<string>("3");
  const [feedAgeInput, setFeedAgeInput] = useState<string>("24");
  const [simBusy, setSimBusy] = useState<boolean>(false);
  const [simFeedback, setSimFeedback] = useState<ButtonFeedback>("idle");
  const [simError, setSimError] = useState<string | null>(null);

  // Custom journey modal state
  const [customModalOpen, setCustomModalOpen] = useState<boolean>(false);
  const [modalOrigin, setModalOrigin] = useState<string>(
    STATIC_PREVIEW_SAMPLE.journey.leg1.origin
  );
  const [modalHub, setModalHub] = useState<string>(
    STATIC_PREVIEW_SAMPLE.journey.leg1.destination
  );
  const [modalDest, setModalDest] = useState<string>(
    STATIC_PREVIEW_SAMPLE.journey.leg2.destination
  );
  const [modalBuffer, setModalBuffer] = useState<string>("4");
  const [modalPlatform, setModalPlatform] = useState<string>("different");
  const [modalBusy, setModalBusy] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [timetableScenarios, setTimetableScenarios] = useState<readonly ScenarioPreset[]>([]);

  const { margins, nextFeasibleService, dataSource } = activeEval;

  // Smooth animated numerical readouts on backend state changes
  const animTransferNeeded = useAnimatedNumber(margins.transferNeededMin);
  const animSlack = useAnimatedNumber(margins.slackMin);
  const animWorstCase = useAnimatedNumber(margins.worstCaseSlackMin);
  const animDelay = useAnimatedNumber(activeDelayMin);
  const animDataAge = useAnimatedNumber(margins.dataAgeMin);
  const animUncertainty = useAnimatedNumber(margins.uncertaintyMin);

  const ensureTripCreated = useCallback(
    async (journeyToCreate: JourneyInput): Promise<string> => {
      if (backendTripId) {
        return backendTripId;
      }
      const created = await createBackendTrip({
        journey: journeyToCreate,
        alertEmail: "traveller@fogmode.demo",
        now: "2026-12-17T06:25:00+05:30",
        lastUpdateAt: "2026-12-17T06:01:00+05:30"
      });
      setBackendTripId(created.trip.tripId);
      setAlerts(created.alerts);
      created.alerts.forEach((a) => seenAlertIdsRef.current.add(a.alertId));
      return created.trip.tripId;
    },
    [backendTripId]
  );

  const handleRunSimulation = async (overrideDelay?: number, overrideAge?: number) => {
    const parsedDelay = overrideDelay ?? Number(delayInput);
    const parsedAge = overrideAge ?? Number(feedAgeInput);

    if (!Number.isFinite(parsedDelay) || parsedDelay < 0) {
      setSimError("Simulated delay must be a non-negative number of minutes.");
      setSimFeedback("error");
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 0) {
      setSimError("Telemetry age must be zero or positive minutes.");
      setSimFeedback("error");
      return;
    }

    setSimBusy(true);
    setSimError(null);
    setSimFeedback("idle");

    try {
      const tripId = await ensureTripCreated(activeJourney);
      const previousState = activeEval.state;
      const result = await simulateBackendTrip(tripId, {
        delayMin: parsedDelay,
        feedAgeMin: parsedAge,
        now: "2026-12-17T06:25:00+05:30"
      });

      // Only update UI & trigger animations after backend HTTP response confirms success
      setActiveEval(result.trip.assessment);
      setActiveDelayMin(result.trip.currentDelayMin);
      setLastDeduplicated(Boolean(result.deduplicated || result.alertEmitted === null));
      setRecoveryNotice(
        previousState !== "SAFE" && result.trip.assessment.state === "SAFE"
      );

      if (result.alertEmitted && !seenAlertIdsRef.current.has(result.alertEmitted.alertId)) {
        seenAlertIdsRef.current.add(result.alertEmitted.alertId);
        const addedId = result.alertEmitted.alertId;
        setNewAlertIds((prev) => new Set(prev).add(addedId));
        setAlerts((prev) => [result.alertEmitted!, ...prev]);
      }

      setSimFeedback("success");
      window.setTimeout(() => setSimFeedback("idle"), 1100);
    } catch (error) {
      setSimError(
        error instanceof Error
          ? error.message
          : "Simulation failed because backend returned an error."
      );
      setSimFeedback("error");
    } finally {
      setSimBusy(false);
    }
  };

  const handleSelectPreset = (id: string) => {
    setSelectedPresetId(id);
    const found = SIMULATION_PRESETS.find((p) => p.id === id);
    if (!found) {
      return;
    }
    setDelayInput(String(found.delayMin));
    setFeedAgeInput(String(found.feedAgeMin));
    void handleRunSimulation(found.delayMin, found.feedAgeMin);
  };

  const handleOpenCustomModal = async () => {
    setModalError(null);
    setCustomModalOpen(true);
    if (timetableScenarios.length === 0) {
      try {
        const res = await fetchScenarios(1000);
        setTimetableScenarios(res.scenarios);
      } catch {
        // Optional helper preset list; custom form works directly
      }
    }
  };

  const handleCreateCustomTrip = async (event: React.FormEvent) => {
    event.preventDefault();
    const bufferNum = Number(modalBuffer);
    if (!Number.isFinite(bufferNum) || bufferNum < 0) {
      setModalError("User buffer must be 0 or more minutes.");
      return;
    }

    setModalBusy(true);
    setModalError(null);

    const { platform: _ignored1, ...leg1Base } = activeJourney.leg1;
    const { platform: _ignored2, ...leg2Base } = activeJourney.leg2;
    const newJourney: JourneyInput = {
      userBufferMin: bufferNum,
      leg1: {
        ...leg1Base,
        origin: modalOrigin.trim() || "Bengaluru City",
        destination: modalHub.trim() || "Mysuru Junction",
        ...(modalPlatform !== "unknown" ? { platform: "2" } : {})
      },
      leg2: {
        ...leg2Base,
        origin: modalHub.trim() || "Mysuru Junction",
        destination: modalDest.trim() || "Mangaluru Central",
        ...(modalPlatform === "same" ? { platform: "2" } : modalPlatform === "different" ? { platform: "4" } : {})
      }
    };

    try {
      const created = await createBackendTrip({
        journey: newJourney,
        alertEmail: "traveller@fogmode.demo",
        now: "2026-12-17T06:25:00+05:30",
        lastUpdateAt: "2026-12-17T06:01:00+05:30"
      });
      setBackendTripId(created.trip.tripId);
      setActiveJourney(created.trip.journey);
      setActiveEval(created.trip.assessment);
      setActiveDelayMin(created.trip.currentDelayMin);
      setAlerts(created.alerts);
      seenAlertIdsRef.current = new Set(created.alerts.map((a) => a.alertId));
      setNewAlertIds(new Set());
      setLastDeduplicated(false);
      setRecoveryNotice(false);
      setCustomModalOpen(false);
    } catch (error) {
      setModalError(
        error instanceof Error
          ? error.message
          : "Unable to create trip against local backend."
      );
    } finally {
      setModalBusy(false);
    }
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
                {STATIC_PREVIEW_SAMPLE.seasonNote}
              </span>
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
              {dataSource.label}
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
                      Dep {formatLocalClock(activeJourney.leg2.scheduledTime)}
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
                  setActiveTab("alerts");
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
                onClick={() => void handleOpenCustomModal()}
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
                  <p className="fm-section-kicker">
                    Next Feasible Service · {nextFeasibleService.service.dataMode}
                  </p>
                  <p className="fm-next-figure tabular-nums">
                    {nextFeasibleService.service.serviceId} · +{nextFeasibleService.slackMin} min slack
                  </p>
                  <div className="fm-sub-pills">
                    <div className="fm-sub-pill">
                      <span className="fm-sub-pill__label">
                        {nextFeasibleService.service.lineName}
                      </span>
                      <span className="fm-sub-pill__value tabular-nums">
                        {formatLocalClock(nextFeasibleService.service.scheduledDeparture)} →{" "}
                        {formatLocalClock(nextFeasibleService.service.scheduledArrival)}
                      </span>
                    </div>
                    <div className="fm-sub-pill">
                      <span className="fm-sub-pill__label">Destination</span>
                      <span className="fm-sub-pill__value">
                        {nextFeasibleService.service.destination} (Plat{" "}
                        {nextFeasibleService.service.platform ?? "TBD"})
                      </span>
                    </div>
                  </div>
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
                  <p className="fm-next-figure">No later timetable fixture</p>
                  <p className="fm-verdict-copy">
                    The Milestone 3 timetable fixture has no verified onward service matching
                    this corridor; Fog Mode never invents fallback trains.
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
              onClick={() => setActiveTab("transfer")}
            >
              Transfer &amp; Explainability
            </button>
            <button
              type="button"
              className="fm-subnav-tab"
              aria-pressed={activeTab === "alerts"}
              onClick={() => setActiveTab("alerts")}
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
                      <span className="tabular-nums">{formatLocalClock(margins.predictedArrival1)}</span>{" "}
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
                          {activeJourney.leg1.lineName} · Sched {formatLocalClock(activeJourney.leg1.scheduledTime)} · Pred{" "}
                          {formatLocalClock(margins.predictedArrival1)} · Plat {activeJourney.leg1.platform ?? "TBD"}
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
                          {activeJourney.leg2.lineName} · Dep {formatLocalClock(activeJourney.leg2.scheduledTime)} ·{" "}
                          Plat {activeJourney.leg2.platform ?? "TBD"}
                        </span>
                      </RevealOnScroll>
                    </div>

                    <div className="fm-inline-cluster">
                      <Button variant="primary" size="sm" onClick={() => setActiveTab("alerts")}>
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
                    ALERT ENGINE &amp; BACKEND SIMULATOR · {backendTripId ? `TRIP ${backendTripId.slice(0, 8)}` : "READY TO CREATE"}
                  </span>
                  <span>
                    {backendOnline ? "BACKEND CONNECTED (/api)" : "REQUIRES LOCAL BACKEND :3001"} · {dataSource.mode}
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
                        onChange={(e) => setDelayInput(e.target.value)}
                      />
                      <Input
                        label="Telemetry Age (minutes)"
                        type="number"
                        min={0}
                        value={feedAgeInput}
                        onChange={(e) => setFeedAgeInput(e.target.value)}
                      />
                    </div>

                    {simError ? (
                      <ErrorState
                        title="Simulation request failed"
                        message={simError}
                        retryLabel="Retry simulation"
                        retrying={simBusy}
                        onRetry={() => void handleRunSimulation()}
                      />
                    ) : null}

                    <div className="fm-inline-cluster">
                      <Button
                        variant="primary"
                        loading={simBusy}
                        feedback={simFeedback}
                        onClick={() => void handleRunSimulation()}
                      >
                        {simBusy ? "Evaluating with backend…" : "Run Backend Simulation"}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleOpenCustomModal()}
                      >
                        Customize Journey
                      </Button>
                      {lastDeduplicated ? (
                        <Badge tone="NEUTRAL" label="DUPLICATE ALERT SUPPRESSED" />
                      ) : null}
                    </div>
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
                                <Badge tone={alert.currentState} />
                              </div>
                              <p className="fm-editorial-copy" style={{ marginTop: "0.35rem" }}>
                                {alert.summary}
                              </p>
                              <p className="fm-field__hint tabular-nums" style={{ marginTop: "0.25rem" }}>
                                {alert.previousState} → {alert.currentState} ·{" "}
                                {alert.notificationStatus} · {alert.idempotencyKey}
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
              <p className="fm-section-kicker">
                Recommended Fallback · {nextFeasibleService.service.dataMode}
              </p>
              <p className="fm-leg-route">
                {nextFeasibleService.service.serviceId} · {nextFeasibleService.service.lineName}
              </p>
              <p className="fm-editorial-copy" style={{ marginTop: "0.375rem" }}>
                {nextFeasibleService.service.origin} → {nextFeasibleService.service.destination} ·{" "}
                <span className="tabular-nums">
                  {formatLocalClock(nextFeasibleService.service.scheduledDeparture)}
                </span>{" "}
                (Platform {nextFeasibleService.service.platform ?? "TBD"}) ·{" "}
                <strong className="tabular-nums">+{nextFeasibleService.slackMin} min slack</strong>
              </p>
            </div>
          ) : null}
        </div>
      </RevealOnScroll>

      {/* Accessible Modal for customizing a tracked two-leg journey */}
      <Modal
        open={customModalOpen}
        title="Customize Two-Train Connection"
        subtitle="POST /trips · DEMO_SIMULATED"
        onClose={() => setCustomModalOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateCustomTrip(e)} className="fm-stack fm-stack--compact">
          <Input
            label="Leg 1 Origin Station"
            value={modalOrigin}
            onChange={(e) => setModalOrigin(e.target.value)}
            required
          />
          <Input
            label="Transfer Station"
            value={modalHub}
            onChange={(e) => setModalHub(e.target.value)}
            required
          />
          <Input
            label="Final Destination"
            value={modalDest}
            onChange={(e) => setModalDest(e.target.value)}
            required
          />
          <div className="fm-sim-grid">
            <Input
              label="Personal Buffer (min)"
              type="number"
              min={0}
              value={modalBuffer}
              onChange={(e) => setModalBuffer(e.target.value)}
            />
            <Select
              label="Platform Relationship"
              value={modalPlatform}
              onChange={(e) => setModalPlatform(e.target.value)}
              options={[
                { value: "same", label: "Same platform (+3m)" },
                { value: "different", label: "Different platforms (+8m)" },
                { value: "unknown", label: "Unknown (+10m)" }
              ]}
            />
          </div>
          {modalError ? (
            <ErrorState
              title="Trip creation failed"
              message={modalError}
            />
          ) : null}
          <div className="fm-inline-cluster" style={{ justifyContent: "flex-end" }}>
            <Button variant="secondary" size="sm" onClick={() => setCustomModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={modalBusy}>
              {modalBusy ? "Creating trip…" : "Create Tracked Trip"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
