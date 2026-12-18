import { useEffect, useRef } from "react";
import type { RiskState } from "@fog-mode/shared";
import type { TripSessionController } from "../hooks/useTripSession";
import { formatIndianDateTime } from "../lib/journeyForm";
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
  readonly id: string;
  readonly label: string;
  readonly delayMin: number;
  readonly feedAgeMin: number;
}

const SIMULATION_PRESETS: readonly SimulationPresetOption[] = [
  { id: "safe-clear", label: "On time (0m · Fresh)", delayMin: 0, feedAgeMin: 1 },
  { id: "at-risk-stale", label: "Fog & stale (3m · 24m old)", delayMin: 3, feedAgeMin: 24 },
  { id: "missed-heavy", label: "Heavy delay (18m · 6m old)", delayMin: 18, feedAgeMin: 6 },
  { id: "recover-safe", label: "Cleared (1m · Fresh)", delayMin: 1, feedAgeMin: 1 }
];

function formatStateLabel(state: RiskState): string {
  if (state === "SAFE") {
    return "Safe";
  }
  if (state === "MISSED") {
    return "Missed";
  }
  return "At Risk";
}

export function DemoControlsDrawer({
  open,
  onClose,
  session
}: DemoControlsDrawerProps): React.JSX.Element | null {
  const sliderTimerRef = useRef<number | null>(null);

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
        aria-label="Demo controls and delay simulator"
      >
        <div className="fm-drawer__header">
          <div>
            <p className="fm-section-kicker">Demo data · Simulated</p>
            <h2 className="fm-section-title">Demo Controls</h2>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            aria-label="Close demo controls"
          >
            Close
          </Button>
        </div>

        <div className="fm-drawer__body fm-stack">
          <div>
            <p className="fm-field__hint" style={{ marginBottom: "0.75rem" }}>
              Move the slider to simulate Train 1 fog delays and watch the connection verdict update
              live.
            </p>

            <div className="fm-slider-group">
              <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                <label htmlFor="drawer-delay-slider" className="fm-field__label">
                  Train 1 Delay
                </label>
                <span className="fm-slider-readout fm-mono-data">+{sliderDelayValue} min</span>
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
              label="Delay (minutes)"
              type="number"
              min={0}
              value={delayInput}
              onChange={(e) => session.setDelayInput(e.target.value)}
            />
            <Input
              label="Update Age (min ago)"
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
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          {simError ? (
            <ErrorState
              title="Simulation failed"
              message={simError}
              retryLabel="Try again"
              retrying={simBusy}
              onRetry={() => void session.runSimulation()}
            />
          ) : null}

          {monitorError ? (
            <ErrorState
              title="Refresh failed"
              message={monitorError}
              retryLabel="Try again"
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
              {simBusy ? "Updating…" : "Apply Delay"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={monitorBusy}
              feedback={monitorFeedback}
              onClick={() => void session.runMonitor()}
            >
              {monitorBusy ? "Checking…" : "Refresh Status"}
            </Button>
          </div>

          <div>
            <div
              className="fm-inline-cluster"
              style={{ justifyContent: "space-between", marginBottom: "0.5rem" }}
            >
              <span className="fm-section-kicker" style={{ margin: 0 }}>
                Alert History ({alerts.length})
              </span>
              {activeTrip?.alertEmail ? (
                <span className="fm-field__hint">{activeTrip.alertEmail}</span>
              ) : null}
            </div>

            {lastDeduplicated ? (
              <p className="fm-field__hint" style={{ marginBottom: "0.5rem" }}>
                Status unchanged — duplicate alert suppressed.
              </p>
            ) : null}

            {alerts.length === 0 ? (
              <p className="fm-field__hint">
                No alerts yet. Trigger a state change above to see alerts recorded here.
              </p>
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
                          {formatStateLabel(alert.previousState)} →{" "}
                          {formatStateLabel(alert.currentState)}
                        </strong>
                        <Badge tone={alert.currentState} />
                      </div>
                      <p className="fm-field__hint fm-mono-data" style={{ marginTop: "0.25rem" }}>
                        {formatIndianDateTime(alert.createdAt)} · {alert.notificationDetail}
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
