import { useEffect, useRef } from "react";
import type { TripSessionController } from "../hooks/useTripSession";
import { formatIstDateTime, useI18n } from "../i18n";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { ErrorState } from "./FeedbackStates";
import { Input } from "./FormControls";

export interface DemoControlsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly session: TripSessionController;
}

interface SimulationPresetOption {
  readonly id: "safe-clear" | "at-risk-stale" | "missed-heavy" | "recover-safe";
  readonly delayMin: number;
  readonly feedAgeMin: number;
}

const SIMULATION_PRESETS: readonly SimulationPresetOption[] = [
  { id: "safe-clear", delayMin: 0, feedAgeMin: 1 },
  { id: "at-risk-stale", delayMin: 3, feedAgeMin: 24 },
  { id: "missed-heavy", delayMin: 18, feedAgeMin: 6 },
  { id: "recover-safe", delayMin: 1, feedAgeMin: 1 }
];

export function DemoControlsDrawer({
  open,
  onClose,
  session
}: DemoControlsDrawerProps): React.JSX.Element | null {
  const sliderTimerRef = useRef<number | null>(null);
  const { locale, t } = useI18n();

  const {
    activeTrip,
    alerts,
    delayInput,
    feedAgeInput,
    lastDeduplicated,
    monitorBusy,
    monitorError,
    monitorFeedback,
    newAlertIds,
    selectedPresetId,
    simBusy,
    simError,
    simFeedback
  } = session;

  const sliderDelayValue = Math.min(45, Math.max(0, Number(delayInput) || 0));

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (sliderTimerRef.current !== null) {
        window.clearTimeout(sliderTimerRef.current);
      }
    };
  }, []);

  if (!open) {
    return null;
  }

  const handleSliderChange = (nextDelayStr: string) => {
    session.setDelayInput(nextDelayStr);
    const nextDelay = Number(nextDelayStr);
    if (!Number.isFinite(nextDelay)) {
      return;
    }
    if (sliderTimerRef.current !== null) {
      window.clearTimeout(sliderTimerRef.current);
    }
    sliderTimerRef.current = window.setTimeout(() => {
      void session.runSimulation(nextDelay);
    }, 180);
  };

  const handlePresetClick = (preset: SimulationPresetOption) => {
    session.setSelectedPresetId(preset.id);
    session.setDelayInput(String(preset.delayMin));
    session.setFeedAgeInput(String(preset.feedAgeMin));
    void session.runSimulation(preset.delayMin, preset.feedAgeMin);
  };

  return (
    <div
      className="fm-drawer-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        className="fm-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={t("tabs.alerts")}
      >
        <div className="fm-drawer__header">
          <div>
            <p className="fm-section-kicker">{t("risk.state.NEUTRAL")}</p>
            <h2 className="fm-section-title">{t("tabs.alerts")}</h2>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            aria-label={t("modal.closeAria")}
          >
            {t("modal.close")}
          </Button>
        </div>

        <div className="fm-drawer__body fm-stack">
          <div>
            <p className="fm-field__hint" style={{ marginBottom: "0.75rem" }}>
              {t("simulator.description")}
            </p>

            <div className="fm-slider-group">
              <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                <label htmlFor="drawer-delay-slider" className="fm-field__label">
                  {t("simulator.delayLabel")}
                </label>
                <span className="fm-slider-readout fm-mono-data">
                  {t("hero.minutesValue", { value: `+${sliderDelayValue}` })}
                </span>
              </div>
              <input
                id="drawer-delay-slider"
                type="range"
                min={0}
                max={45}
                step={1}
                value={sliderDelayValue}
                className="fm-slider"
                onChange={(e) => handleSliderChange(e.target.value)}
              />
              <div className="fm-slider-scale fm-mono-data">
                <span>0m</span>
                <span>15m</span>
                <span>30m</span>
                <span>45m</span>
              </div>
            </div>
          </div>

          <div className="fm-sim-grid">
            <Input
              label={t("simulator.delayLabel")}
              type="number"
              min={0}
              value={delayInput}
              onChange={(e) => session.setDelayInput(e.target.value)}
            />
            <Input
              label={t("simulator.ageLabel")}
              type="number"
              min={0}
              value={feedAgeInput}
              onChange={(e) => session.setFeedAgeInput(e.target.value)}
            />
          </div>

          <div className="fm-preset-grid">
            {SIMULATION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="fm-preset-chip"
                aria-pressed={selectedPresetId === preset.id}
                onClick={() => handlePresetClick(preset)}
              >
                <span>{t(`simulator.presets.${preset.id}` as const)}</span>
              </button>
            ))}
          </div>

          {simError ? (
            <ErrorState
              title={t("simulator.errorTitle")}
              message={simError}
              retryLabel={t("simulator.errorRetry")}
              retrying={simBusy}
              onRetry={() => void session.runSimulation()}
            />
          ) : null}

          {monitorError ? (
            <ErrorState
              title={t("simulator.monitorErrorTitle")}
              message={monitorError}
              retryLabel={t("simulator.monitorErrorRetry")}
              retrying={monitorBusy}
              onRetry={() => void session.runMonitor()}
            />
          ) : null}

          <div className="fm-inline-cluster">
            <Button
              variant="primary"
              size="sm"
              loading={simBusy}
              feedback={simFeedback}
              onClick={() => void session.runSimulation()}
            >
              {simBusy ? t("simulator.runBusy") : t("simulator.runIdle")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={monitorBusy}
              feedback={monitorFeedback}
              onClick={() => void session.runMonitor()}
            >
              {monitorBusy ? t("simulator.monitorBusy") : t("simulator.monitorIdle")}
            </Button>
          </div>

          <div>
            <div
              className="fm-inline-cluster"
              style={{ justifyContent: "space-between", marginBottom: "0.5rem" }}
            >
              <span className="fm-section-kicker" style={{ margin: 0 }}>
                {t("alerts.logTitle", { count: alerts.length })}
              </span>
              {activeTrip?.alertEmail ? (
                <span className="fm-field__hint">{activeTrip.alertEmail}</span>
              ) : null}
            </div>

            {lastDeduplicated ? (
              <p className="fm-field__hint" style={{ marginBottom: "0.5rem" }}>
                {t("simulator.duplicateBadge")}
              </p>
            ) : null}

            {alerts.length === 0 ? (
              <p className="fm-field__hint">{t("alerts.emptyBody")}</p>
            ) : (
              <ul className="fm-alert-list" aria-live="polite">
                {alerts.map((alert) => {
                  const isFresh = newAlertIds.has(alert.alertId);
                  return (
                    <li
                      key={alert.alertId}
                      className={`fm-alert-card ${isFresh ? "fm-alert-item--new" : ""}`}
                    >
                      <div
                        className="fm-inline-cluster"
                        style={{ justifyContent: "space-between" }}
                      >
                        <strong>
                          {t(`alerts.transition.${alert.transitionType}` as const)}
                        </strong>
                        <Badge tone={alert.currentState} />
                      </div>
                      <p className="fm-field__hint fm-mono-data" style={{ marginTop: "0.25rem" }}>
                        {formatIstDateTime(alert.createdAt, locale)} ·{" "}
                        {t(`alerts.notificationStatus.${alert.notificationStatus}` as const)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
