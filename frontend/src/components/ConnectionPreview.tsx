import type { RiskState } from "@fog-mode/shared";
import { STATIC_PREVIEW_SAMPLE } from "../data/staticPreview";
import type { TripSessionController } from "../hooks/useTripSession";
import { formatIndianTime } from "../lib/journeyForm";
import { useAnimatedNumber } from "../lib/motion";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Panel } from "./Card";
import { EmptyState, ErrorState, LoadingState } from "./FeedbackStates";
import { StatusIndicator } from "./StatusIndicator";

export interface ConnectionPreviewProps {
  readonly heroStage?: "waiting" | "ready";
  readonly session: TripSessionController;
  readonly onOpenPlanTrip?: () => void;
  readonly onOpenDemoDrawer?: () => void;
}

function getFreshnessInfo(ageMin: number): {
  readonly label: string;
  readonly tone: "simulated" | "stale" | "neutral";
  readonly text: string;
} {
  if (ageMin >= 6) {
    return {
      label: "Stale",
      tone: "stale",
      text: `Updated ${ageMin} min ago`
    };
  }
  if (ageMin >= 3) {
    return {
      label: "Aging",
      tone: "neutral",
      text: `Updated ${ageMin} min ago`
    };
  }
  return {
    label: "Fresh",
    tone: "simulated",
    text: `Updated ${ageMin} min ago`
  };
}

function getVerdictCopy(state: RiskState, leg2LineName: string, isStale: boolean): {
  readonly headline: string;
  readonly detail: string;
} {
  if (state === "SAFE") {
    return {
      headline: "You'll make it, with time for chai",
      detail: `Plenty of margin to catch ${leg2LineName} at the transfer station.`
    };
  }
  if (state === "MISSED") {
    return {
      headline: "Too tight — plan for the next train",
      detail: `Your incoming train arrives too late for ${leg2LineName}. Check the backup options below.`
    };
  }
  return {
    headline: "Cutting it close",
    detail: isStale
      ? `The last update is getting old, so your margin before ${leg2LineName} is uncertain.`
      : `Margin before ${leg2LineName} is tight — head straight to your connecting platform.`
  };
}

function StatusIcon({ state }: { readonly state: RiskState }): React.JSX.Element {
  if (state === "SAFE") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  if (state === "MISSED") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="m15 9-6 6M9 9l6 6" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function ConnectionPreview({
  session,
  onOpenPlanTrip,
  onOpenDemoDrawer
}: ConnectionPreviewProps): React.JSX.Element {
  const activeJourney = session.activeTrip?.journey ?? STATIC_PREVIEW_SAMPLE.journey;
  const activeEval = session.activeTrip?.assessment ?? STATIC_PREVIEW_SAMPLE.evaluation;
  const activeDelayMin =
    session.activeTrip?.currentDelayMin ?? STATIC_PREVIEW_SAMPLE.journey.leg1.estimatedDelayMin;

  const {
    activeTrip,
    backendOnline,
    creatingTrip,
    hydrationStatus,
    lastError,
    monitorBusy,
    offlineMode,
    recoveryNotice,
    staleRecoveryNotice,
    trips
  } = session;

  const { margins, nextFeasibleService, dataSource } = activeEval;

  const animTransferNeeded = useAnimatedNumber(margins.transferNeededMin);
  const animSlack = useAnimatedNumber(margins.slackMin);
  const animWorstCase = useAnimatedNumber(margins.worstCaseSlackMin);
  const animDelay = useAnimatedNumber(activeDelayMin);
  const animDataAge = useAnimatedNumber(margins.dataAgeMin);

  const freshness = getFreshnessInfo(animDataAge);
  const verdict = getVerdictCopy(
    activeEval.state,
    activeJourney.leg2.lineName,
    dataSource.isStale
  );

  const headlineNumberText =
    animSlack >= 0 ? `${animSlack} min spare` : `${Math.abs(animSlack)} min short`;

  // Horizontal timeline segment widths (proportional, clamped for readability)
  const totalSpan = Math.max(15, margins.transferNeededMin + Math.max(0, margins.slackMin) + 8);
  const platformPct = Math.round((margins.platformBufferMin / totalSpan) * 100);
  const userBufferPct = Math.round((margins.userBufferMin / totalSpan) * 100);
  const slackPct = Math.max(10, 100 - platformPct - userBufferPct);

  return (
    <section className="fm-result-stage fm-stack" aria-label="Connection verdict and backup trains">
      {hydrationStatus === "loading" ? (
        <LoadingState label="Checking fog conditions..." />
      ) : staleRecoveryNotice ? (
        <ErrorState
          title="Previous trip session expired"
          message="Your earlier demo trip is no longer on the server. Start a fresh demo trip to continue."
          retryLabel={creatingTrip ? "Starting trip…" : "Start Demo Trip"}
          retrying={creatingTrip}
          onRetry={() => void session.createDemoTrip()}
        />
      ) : lastError && lastError.statusCode === 503 ? (
        <ErrorState
          title="Backend offline · Preview mode"
          message={
            activeTrip
              ? "Cannot reach the server right now. Showing your last saved connection check."
              : "Cannot reach the server right now. Showing a sample route — live delay simulation requires the backend."
          }
          retryLabel="Reconnect"
          retrying={false}
          onRetry={() => void session.retryLastAction()}
        />
      ) : lastError && lastError.statusCode === 504 ? (
        <ErrorState
          title="Request timed out"
          message={lastError.message}
          retryLabel="Try again"
          retrying={monitorBusy}
          onRetry={() => void session.retryLastAction()}
        />
      ) : lastError ? (
        <ErrorState
          title="Something went wrong"
          message={lastError.message}
          retryLabel="Try again"
          retrying={monitorBusy || creatingTrip}
          onRetry={() => void session.retryLastAction()}
        />
      ) : !activeTrip && backendOnline ? (
        trips.length === 0 ? (
          <EmptyState
            title="Ready to check your connection"
            description="Edit the route above or start a sample Bengaluru → Mysuru → Mangaluru trip."
            actionLabel={creatingTrip ? "Starting…" : "Start Sample Trip"}
            onAction={() => void session.createDemoTrip()}
          />
        ) : (
          <EmptyState
            title={`Resume a saved trip (${trips.length} available)`}
            description="Pick up where you left off or plan a new connection."
            actionLabel={`Resume ${trips[0]!.journey.leg1.origin} → ${trips[0]!.journey.leg2.destination}`}
            onAction={() => void session.selectTrip(trips[0]!.tripId)}
          />
        )
      ) : null}

      {activeTrip && !activeTrip.active ? (
        <Panel tone="icy">
          <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
            <div className="fm-inline-cluster">
              <Badge tone="NEUTRAL" label="Completed" />
              <strong>This trip&apos;s departure window has passed.</strong>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={creatingTrip}
              onClick={() => void session.createDemoTrip()}
            >
              Start Fresh Demo Trip
            </Button>
          </div>
        </Panel>
      ) : null}

      {/* Main Verdict Card (single card level, soft shadow, clear hierarchy) */}
      <div className="fm-verdict-card" data-risk-state={activeEval.state}>
        <div className="fm-verdict-card__top">
          <div className="fm-verdict-status" data-risk-state={activeEval.state}>
            <StatusIcon state={activeEval.state} />
            <Badge tone={activeEval.state} />
            {recoveryNotice ? <Badge tone="SAFE" label="Back to Safe" /> : null}
            {offlineMode ? <Badge tone="NEUTRAL" label="Offline preview" /> : null}
          </div>

          <div className="fm-freshness-row">
            <Badge
              tone={dataSource.mode === "LIVE_RAILKIT" ? "SAFE" : "NEUTRAL"}
              label={dataSource.mode === "LIVE_RAILKIT" ? "LIVE_RAILKIT" : "DEMO_SIMULATED"}
            />
            <StatusIndicator
              tone={freshness.tone}
              label={freshness.label}
              detail={freshness.text}
            />
            <button
              type="button"
              className="fm-icon-btn fm-icon-btn--sm"
              aria-label="Refresh connection status"
              title="Refresh status"
              disabled={monitorBusy}
              onClick={() => void session.runMonitor()}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
            </button>
          </div>
        </div>

        <div className="fm-verdict-hero">
          <p className="fm-verdict-number fm-mono-data" id="verdict-heading">
            {headlineNumberText}
          </p>
          <h2 className="fm-verdict-headline">{verdict.headline}</h2>
          <p className="fm-verdict-detail">{verdict.detail}</p>
        </div>

        {/* Horizontal Transfer Timeline Bar */}
        <div className="fm-hbar" aria-label="Transfer timeline">
          <div className="fm-hbar__endpoints">
            <div>
              <span className="fm-hbar__tag">Train 1 arrives</span>
              <span className="fm-hbar__time fm-mono-data">
                {formatIndianTime(margins.predictedArrival1)} (+{animDelay}m)
              </span>
            </div>
            <div style={{ textAlign: "right" }}>
              <span className="fm-hbar__tag">Train 2 departs</span>
              <span className="fm-hbar__time fm-mono-data">
                {formatIndianTime(activeJourney.leg2.scheduledTime)}
              </span>
            </div>
          </div>

          <div className="fm-hbar__track" role="img" aria-label={`Platform walk ${margins.platformBufferMin} min, personal buffer ${margins.userBufferMin} min, margin ${animSlack} min`}>
            <div
              className="fm-hbar__seg fm-hbar__seg--walk"
              style={{ width: `${platformPct}%` }}
              title={`Platform change: ${margins.platformBufferMin} min`}
            >
              <span>Walk {margins.platformBufferMin}m</span>
            </div>
            <div
              className="fm-hbar__seg fm-hbar__seg--buffer"
              style={{ width: `${userBufferPct}%` }}
              title={`Your buffer: ${margins.userBufferMin} min`}
            >
              <span>Buffer {margins.userBufferMin}m</span>
            </div>
            <div
              className={`fm-hbar__seg ${
                activeEval.state === "SAFE"
                  ? "fm-hbar__seg--safe"
                  : activeEval.state === "MISSED"
                    ? "fm-hbar__seg--missed"
                    : "fm-hbar__seg--risk"
              }`}
              style={{ width: `${slackPct}%` }}
            >
              <span>
                {animSlack >= 0 ? `+${animSlack}m spare` : `${animSlack}m short`}
              </span>
            </div>
          </div>

          <div className="fm-hbar__meta">
            <span>
              Transfer needed: <strong className="fm-mono-data">{animTransferNeeded} min</strong>
            </span>
            <span>
              Worst-case margin:{" "}
              <strong className="fm-mono-data">
                {animWorstCase >= 0 ? `+${animWorstCase}` : animWorstCase} min
              </strong>
            </span>
          </div>
        </div>

        {/* Collapsed "See why" expander with the 4 reasons */}
        <details className="fm-disclosure">
          <summary className="fm-disclosure__summary">
            <span className="fm-disclosure__title">See why</span>
            <span className="fm-disclosure__meta">4 factors checked</span>
          </summary>
          <div className="fm-disclosure__body">
            <ol className="fm-numbered-list">
              {activeEval.reasons.map((reason, index) => (
                <li key={reason.code} className="fm-numbered-item">
                  <span className="fm-numbered-item__num fm-mono-data">0{index + 1}</span>
                  <div>
                    <p className="fm-numbered-item__title">{reason.title}</p>
                    <p className="fm-numbered-item__detail">{reason.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </details>

        <div className="fm-verdict-actions">
          {onOpenPlanTrip ? (
            <Button variant="secondary" size="sm" onClick={onOpenPlanTrip}>
              Edit Route
            </Button>
          ) : null}
          {onOpenDemoDrawer ? (
            <Button variant="secondary" size="sm" onClick={onOpenDemoDrawer}>
              Simulate Delay
            </Button>
          ) : null}
        </div>
      </div>

      {/* Backup Options directly under the verdict as clean cards */}
      {nextFeasibleService ? (
        <div className="fm-backup-card">
          <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
            <span className="fm-section-kicker">Next Backup Train</span>
            {nextFeasibleService.isTentativeDueToStaleData ? (
              <Badge tone="AT_RISK" label="Tentative · Old update" />
            ) : (
              <Badge tone="SAFE" label="Available" />
            )}
          </div>

          <div className="fm-backup-card__main">
            <div>
              <p className="fm-backup-card__title">
                <span className="fm-mono-data">{nextFeasibleService.service.serviceId}</span> ·{" "}
                {nextFeasibleService.service.lineName}
              </p>
              <p className="fm-field__hint">
                {nextFeasibleService.service.origin} → {nextFeasibleService.service.destination} ·
                Platform{" "}
                <span className="fm-mono-data">
                  {nextFeasibleService.service.platform ?? "TBD"}
                </span>
              </p>
            </div>
            <div className="fm-backup-card__times fm-mono-data">
              <span>
                {formatIndianTime(nextFeasibleService.service.scheduledDeparture)} →{" "}
                {formatIndianTime(nextFeasibleService.service.scheduledArrival)}
              </span>
              <span className="fm-backup-card__margin">
                +{nextFeasibleService.slackMin} min spare
              </span>
            </div>
          </div>

          {nextFeasibleService.isTentativeDueToStaleData ? (
            <p className="fm-fallback-warning">
              Update is old — check station departure boards before relying on this backup train.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="fm-backup-card">
          <span className="fm-section-kicker">Next Backup Train</span>
          <p className="fm-backup-card__title" style={{ marginTop: "0.25rem" }}>
            No later train in demo timetable
          </p>
          <p className="fm-field__hint">
            No later service from {activeJourney.leg2.origin} to {activeJourney.leg2.destination}{" "}
            leaves after your predicted arrival.
          </p>
        </div>
      )}
    </section>
  );
}
