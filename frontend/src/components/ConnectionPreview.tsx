import type { RiskState } from "@fog-mode/shared";
import type { TripSessionController } from "../hooks/useTripSession";
import { formatIstTime, localizeStationName, useI18n } from "../i18n";
import { localizeRiskReason } from "../i18n/backendText";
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
  const { locale, t } = useI18n();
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

  const activeJourney = activeTrip?.journey;
  const activeEval = activeTrip?.assessment;
  const activeDelayMin =
    activeTrip?.currentDelayMin ?? activeJourney?.leg1.estimatedDelayMin ?? 0;
  const margins = activeEval?.margins;

  const animTransferNeeded = useAnimatedNumber(margins?.transferNeededMin ?? 0);
  const animSlack = useAnimatedNumber(margins?.slackMin ?? 0);
  const animWorstCase = useAnimatedNumber(margins?.worstCaseSlackMin ?? 0);
  const animDelay = useAnimatedNumber(activeDelayMin);
  const animDataAge = useAnimatedNumber(margins?.dataAgeMin ?? 0);

  const statusNotice =
    hydrationStatus === "loading" ? (
      <LoadingState label={t("feedback.loadingDefault")} />
    ) : staleRecoveryNotice ? (
      <ErrorState
        title={t("feedback.stale404Title")}
        message={staleRecoveryNotice.message}
        retryLabel={creatingTrip ? t("feedback.stale404RetryBusy") : t("feedback.stale404Retry")}
        retrying={creatingTrip}
        onRetry={() => void session.createDemoTrip()}
      />
    ) : lastError && lastError.statusCode === 503 ? (
      <ErrorState
        title={t("feedback.offlineTitle")}
        message={
          activeTrip
            ? t("feedback.offlineWithTrip", {
                message: lastError.message,
                shortId: activeTrip.tripId.slice(0, 8)
              })
            : t("feedback.offlineNoTripLocal", { message: lastError.message })
        }
        retryLabel={t("feedback.reconnect")}
        retrying={false}
        onRetry={() => void session.retryLastAction()}
      />
    ) : lastError && lastError.statusCode === 504 ? (
      <ErrorState
        title={t("feedback.timeoutTitle")}
        message={lastError.message}
        retryLabel={t("feedback.retryDefault")}
        retrying={monitorBusy}
        onRetry={() => void session.retryLastAction()}
      />
    ) : lastError ? (
      <ErrorState
        title={t("feedback.genericErrorTitle", {
          status: lastError.statusCode,
          code: lastError.code
        })}
        message={lastError.message}
        retryLabel={t("feedback.retryDefault")}
        retrying={monitorBusy || creatingTrip}
        onRetry={() => void session.retryLastAction()}
      />
    ) : !activeTrip && backendOnline ? (
      trips.length === 0 ? (
        <EmptyState
          title={t("feedback.emptyTitle")}
          description={t("feedback.emptyLocal")}
          actionLabel={creatingTrip ? t("feedback.emptyActionBusy") : t("feedback.emptyAction")}
          onAction={() => void session.createDemoTrip()}
        />
      ) : (
        <EmptyState
          title={t(
            trips.length === 1
              ? "feedback.availableTripsTitle_one"
              : "feedback.availableTripsTitle_other",
            { count: trips.length }
          )}
          description={t("feedback.availableTripsBody")}
          actionLabel={t("feedback.restoreTrip", { shortId: trips[0]!.tripId.slice(0, 8) })}
          onAction={() => void session.selectTrip(trips[0]!.tripId)}
        />
      )
    ) : null;

  // Never present a static sample as if it were the traveller's evaluated trip.
  if (!activeTrip || !activeJourney || !activeEval || !margins) {
    return (
      <section className="fm-result-stage fm-stack" aria-label={t("feedback.emptyTitle")}>
        {statusNotice}
      </section>
    );
  }

  const { nextFeasibleService, dataSource } = activeEval;

  const freshness = {
    label: dataSource.isStale ? t("hero.staleTelemetry") : t("hero.freshTelemetry"),
    tone: (dataSource.isStale ? "stale" : "simulated") as "stale" | "simulated",
    text: t("hero.agePill", { age: animDataAge })
  };
  const verdict = {
    headline:
      activeEval.state === "SAFE"
        ? t("transfer.headingSafe")
        : activeEval.state === "MISSED"
          ? t("transfer.headingMissed")
          : t("transfer.headingAtRisk"),
    detail:
      activeEval.state === "SAFE"
        ? t("risk.summary.SAFE", { worstCase: animWorstCase })
        : activeEval.state === "MISSED"
          ? t("risk.summary.MISSED", { slack: animSlack })
          : dataSource.isStale
            ? t("risk.summary.AT_RISK_stale", { worstCase: animWorstCase })
            : t("risk.summary.AT_RISK_narrow", { worstCase: animWorstCase })
  };

  const headlineNumberText = t("hero.minutesValue", {
    value: animSlack >= 0 ? `+${animSlack}` : animSlack
  });

  // Horizontal timeline segment widths (proportional, clamped for readability)
  const totalSpan = Math.max(15, margins.transferNeededMin + Math.max(0, margins.slackMin) + 8);
  const platformPct = Math.round((margins.platformBufferMin / totalSpan) * 100);
  const userBufferPct = Math.round((margins.userBufferMin / totalSpan) * 100);
  const slackPct = Math.max(10, 100 - platformPct - userBufferPct);

  return (
    <section className="fm-result-stage fm-stack" aria-label={t("planner.verdictSectionAria")}>
      {statusNotice}

      {activeTrip && !activeTrip.active ? (
        <Panel tone="icy">
          <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
            <div className="fm-inline-cluster">
              <Badge tone="NEUTRAL" label={t("feedback.completedBadge")} />
              <strong>{t("feedback.windowPassedTitle")}</strong>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={creatingTrip}
              onClick={() => void session.createDemoTrip()}
            >
              {t("feedback.startFreshDemo")}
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
            {recoveryNotice ? <Badge tone="SAFE" label={t("feedback.backToSafeBadge")} /> : null}
            {offlineMode ? <Badge tone="NEUTRAL" label={t("feedback.offlinePreviewBadge")} /> : null}
          </div>

          <div className="fm-freshness-row">
            <Badge
              tone={
                dataSource.mode === "LIVE_RAILKIT" || dataSource.mode === "LIVE"
                  ? "SAFE"
                  : "NEUTRAL"
              }
              label={dataSource.mode}
            />
            <StatusIndicator
              tone={freshness.tone}
              label={freshness.label}
              detail={freshness.text}
            />
            <button
              type="button"
              className="fm-icon-btn fm-icon-btn--sm"
              aria-label={t("planner.refreshStatus")}
              title={t("planner.refreshStatus")}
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
              <span className="fm-hbar__tag">{t("planner.train1Arrives")}</span>
              <span className="fm-hbar__time fm-mono-data">
                {formatIstTime(margins.predictedArrival1, locale)} (+{animDelay}m)
              </span>
            </div>
            <div style={{ textAlign: "right" }}>
              <span className="fm-hbar__tag">{t("planner.train2Departs")}</span>
              <span className="fm-hbar__time fm-mono-data">
                {formatIstTime(activeJourney.leg2.scheduledTime, locale)}
              </span>
            </div>
          </div>

          <div
            className="fm-hbar__track"
            role="img"
            aria-label={`${t("planner.walkShort", { min: margins.platformBufferMin })}, ${t("planner.bufferShort", { min: margins.userBufferMin })}, ${animSlack >= 0 ? t("planner.spareShort", { min: animSlack }) : t("planner.shortShort", { min: Math.abs(animSlack) })}`}
          >
            <div
              className="fm-hbar__seg fm-hbar__seg--walk"
              style={{ width: `${platformPct}%` }}
              title={t("planner.walkShort", { min: margins.platformBufferMin })}
            >
              <span>{t("planner.walkShort", { min: margins.platformBufferMin })}</span>
            </div>
            <div
              className="fm-hbar__seg fm-hbar__seg--buffer"
              style={{ width: `${userBufferPct}%` }}
              title={t("planner.bufferShort", { min: margins.userBufferMin })}
            >
              <span>{t("planner.bufferShort", { min: margins.userBufferMin })}</span>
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
                {animSlack >= 0
                  ? t("planner.spareShort", { min: animSlack })
                  : t("planner.shortShort", { min: Math.abs(animSlack) })}
              </span>
            </div>
          </div>

          <div className="fm-hbar__meta">
            <span>
              {t("planner.transferNeededLabel")}{" "}
              <strong className="fm-mono-data">{t("hero.minutesValue", { value: animTransferNeeded })}</strong>
            </span>
            <span>
              {t("planner.worstCaseLabel")}{" "}
              <strong className="fm-mono-data">
                {t("hero.minutesValue", {
                  value: animWorstCase >= 0 ? `+${animWorstCase}` : animWorstCase
                })}
              </strong>
            </span>
          </div>
        </div>

        {/* Collapsed "See why" expander with the 4 reasons */}
        <details className="fm-disclosure">
          <summary className="fm-disclosure__summary">
            <span className="fm-disclosure__title">{t("tabs.transfer")}</span>
            <span className="fm-disclosure__meta">{activeEval.reasons.length}</span>
          </summary>
          <div className="fm-disclosure__body">
            <ol className="fm-numbered-list">
              {activeEval.reasons.map((reason, index) => {
                const localized = localizeRiskReason(reason, activeEval, activeDelayMin, locale);
                return (
                  <li key={reason.code} className="fm-numbered-item">
                    <span className="fm-numbered-item__num fm-mono-data">0{index + 1}</span>
                    <div>
                      <p className="fm-numbered-item__title">{localized.title}</p>
                      <p className="fm-numbered-item__detail">{localized.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </details>

        <div className="fm-verdict-actions">
          {onOpenPlanTrip ? (
            <Button variant="secondary" size="sm" onClick={onOpenPlanTrip}>
              {t("hero.ctaCustomize")}
            </Button>
          ) : null}
          {onOpenDemoDrawer ? (
            <Button variant="secondary" size="sm" onClick={onOpenDemoDrawer}>
              {t("hero.ctaSimulate")}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Backup Options directly under the verdict as clean cards */}
      {nextFeasibleService ? (
        <div className="fm-backup-card">
          <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
            <span className="fm-section-kicker">
              {t("fallback.kicker", {
                mode:
                  nextFeasibleService.service.dataMode === "LIVE_RAILKIT"
                    ? t("dataMode.LIVE_RAILKIT")
                    : nextFeasibleService.service.dataMode === "LIVE"
                      ? t("dataMode.LIVE")
                      : t("risk.state.NEUTRAL")
              })}
            </span>
            {nextFeasibleService.isTentativeDueToStaleData ? (
              <Badge tone="AT_RISK" label={t("fallback.tentativeBadge")} />
            ) : (
              <Badge tone="SAFE" label={t("risk.state.SAFE")} />
            )}
          </div>

          <div className="fm-backup-card__main">
            <div>
              <p className="fm-backup-card__title">
                <span className="fm-mono-data">{nextFeasibleService.service.serviceId}</span> ·{" "}
                {nextFeasibleService.service.lineName}
              </p>
              <p className="fm-field__hint">
                {localizeStationName(nextFeasibleService.service.origin, locale)} →{" "}
                {localizeStationName(nextFeasibleService.service.destination, locale)} ·{" "}
                {t("fallback.bandPlatform", {
                  platform: nextFeasibleService.service.platform ?? t("fallback.tbd")
                })}
              </p>
            </div>
            <div className="fm-backup-card__times fm-mono-data">
              <span>
                {formatIstTime(nextFeasibleService.service.scheduledDeparture, locale)} →{" "}
                {formatIstTime(nextFeasibleService.service.scheduledArrival, locale)}
              </span>
              <span className="fm-backup-card__margin">
                {t("fallback.bandSlack", { slack: `+${nextFeasibleService.slackMin}` })}
              </span>
            </div>
          </div>

          {nextFeasibleService.isTentativeDueToStaleData ? (
            <p className="fm-fallback-warning">{t("fallback.warningBand")}</p>
          ) : null}
        </div>
      ) : (
        <div className="fm-backup-card">
          <span className="fm-section-kicker">
            {t("fallback.kicker", { mode: t("risk.state.NEUTRAL") })}
          </span>
          <p className="fm-backup-card__title" style={{ marginTop: "0.25rem" }}>
            {t("fallback.noneTitle")}
          </p>
          <p className="fm-field__hint">
            {t("fallback.noneBandBody", {
              origin: localizeStationName(activeJourney.leg2.origin, locale),
              destination: localizeStationName(activeJourney.leg2.destination, locale)
            })}
          </p>
        </div>
      )}
    </section>
  );
}
