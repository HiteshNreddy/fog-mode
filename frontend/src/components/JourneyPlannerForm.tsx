import { useEffect, useId, useRef, useState } from "react";
import type {
  CreateTripRequest,
  JourneyInput,
  PlatformRelation,
  ScenarioPreset
} from "@fog-mode/shared";
import trainsData from "../data/trains.json";
import {
  addMinutesToIsoIst,
  buildCreateTripPayload,
  createRelativeDemoJourney,
  getIstDateChipLabel,
  getIstDateKey,
  INDIAN_CORRIDOR_SCENARIO,
  inferPlatformRelation,
  isoToIstDateKey,
  isoToIstTimeInput,
  istDateAndTimeToIso,
  journeyToFormValues,
  scenarioToFormValues,
  validateJourneyForm,
  type JourneyFormErrors,
  type JourneyFormValues
} from "../lib/journeyForm";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { ErrorState } from "./FeedbackStates";
import { Input, Select } from "./FormControls";
import { StationCombobox } from "./StationCombobox";

interface TrainCatalogEntry {
  readonly serviceId: string;
  readonly lineName: string;
  readonly origin: string;
  readonly destination: string;
  readonly scheduledTime: string;
  readonly platform?: string;
  readonly leg: number;
}

const TRAIN_CATALOG: readonly TrainCatalogEntry[] = trainsData;

export interface JourneyPlannerFormProps {
  readonly active?: boolean;
  readonly hasActiveTrip?: boolean;
  readonly activeJourney: JourneyInput;
  readonly activeAlertEmail?: string;
  readonly scenarios: readonly ScenarioPreset[];
  readonly creating: boolean;
  readonly serverError: string | null;
  readonly onCancel?: () => void;
  readonly cancelLabel?: string;
  readonly onSubmitPayload: (payload: CreateTripRequest) => Promise<boolean>;
}

const POPOVER_FIELDS: readonly (keyof JourneyFormValues)[] = [
  "leg1EstimatedDelayMin",
  "leg1Platform",
  "leg2Platform",
  "userBufferMin",
  "platformRelation",
  "alertEmail"
];

export function JourneyPlannerForm({
  active = true,
  hasActiveTrip = false,
  activeJourney,
  activeAlertEmail = "",
  scenarios,
  creating,
  serverError,
  onCancel,
  cancelLabel = "Cancel",
  onSubmitPayload
}: JourneyPlannerFormProps): React.JSX.Element {
  const resolveDefaultJourney = () =>
    hasActiveTrip ? activeJourney : createRelativeDemoJourney().journey;

  const [values, setValues] = useState<JourneyFormValues>(() =>
    journeyToFormValues(resolveDefaultJourney(), { alertEmail: activeAlertEmail })
  );
  const [errors, setErrors] = useState<JourneyFormErrors>({});
  const [settingsOpen, setSettingsOpen] = useState(false);

  const leg1TrainListId = useId();
  const leg2TrainListId = useId();
  const settingsWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (active) {
      setValues(journeyToFormValues(resolveDefaultJourney(), { alertEmail: activeAlertEmail }));
      setErrors({});
      setSettingsOpen(false);
    }
  }, [active, hasActiveTrip, activeJourney, activeAlertEmail]);

  useEffect(() => {
    if (!settingsOpen) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(event.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  const allScenarios: readonly ScenarioPreset[] = [
    INDIAN_CORRIDOR_SCENARIO,
    ...scenarios.filter((s) => s.id !== INDIAN_CORRIDOR_SCENARIO.id)
  ];

  const selectedScenario = values.selectedPresetId
    ? allScenarios.find((s) => s.id === values.selectedPresetId)
    : undefined;

  const updateField = <K extends keyof JourneyFormValues>(
    field: K,
    nextValue: JourneyFormValues[K]
  ) => {
    setValues((prev) => {
      const updated = { ...prev, [field]: nextValue };

      if (field === "leg1Destination") {
        updated.leg2Origin = nextValue as string;
      }

      if (field === "leg1Platform" || field === "leg2Platform") {
        updated.platformRelation = inferPlatformRelation(
          updated.leg1Platform,
          updated.leg2Platform
        );
      }

      if (field === "platformRelation") {
        const relation = nextValue as PlatformRelation;
        if (relation === "same") {
          const base = updated.leg1Platform.trim() || "2";
          updated.leg1Platform = base;
          updated.leg2Platform = base;
        } else if (relation === "different") {
          const p1 = updated.leg1Platform.trim() || "2";
          const currentP2 = updated.leg2Platform.trim();
          updated.leg1Platform = p1;
          updated.leg2Platform =
            currentP2 && currentP2.toLowerCase() !== p1.toLowerCase()
              ? currentP2
              : p1 === "4"
                ? "2"
                : "4";
        } else {
          updated.leg1Platform = "";
          updated.leg2Platform = "";
        }
      }

      return updated;
    });

    setErrors((prev) => {
      if (!prev[field] && !(field === "leg1Destination" && prev.leg2Origin)) {
        return prev;
      }
      const nextErrors = { ...prev };
      delete nextErrors[field];
      if (field === "leg1Destination") {
        delete nextErrors.leg2Origin;
      }
      if (field === "leg1Platform" || field === "leg2Platform" || field === "platformRelation") {
        delete nextErrors.platformRelation;
      }
      return nextErrors;
    });
  };

  const handleSwapEndpoints = () => {
    setValues((prev) => ({
      ...prev,
      leg1Origin: prev.leg2Destination,
      leg2Destination: prev.leg1Origin
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.leg1Origin;
      delete next.leg2Destination;
      return next;
    });
  };

  const handleTrainIdChange = (leg: 1 | 2, rawId: string) => {
    const matched = TRAIN_CATALOG.find(
      (t) => t.serviceId.toLowerCase() === rawId.trim().toLowerCase()
    );
    if (!matched) {
      updateField(leg === 1 ? "leg1ServiceId" : "leg2ServiceId", rawId);
      return;
    }

    setValues((prev) => {
      const dateKey =
        leg === 1
          ? isoToIstDateKey(prev.leg1ScheduledTime)
          : isoToIstDateKey(prev.leg2ScheduledTime);
      const nextIso = istDateAndTimeToIso(dateKey, matched.scheduledTime);
      if (leg === 1) {
        const nextP1 = matched.platform ?? prev.leg1Platform;
        return {
          ...prev,
          leg1ServiceId: matched.serviceId,
          leg1LineName: matched.lineName,
          leg1Origin: matched.origin,
          leg1Destination: matched.destination,
          leg2Origin: matched.destination,
          leg1ScheduledTime: nextIso,
          leg1Platform: nextP1,
          platformRelation: inferPlatformRelation(nextP1, prev.leg2Platform)
        };
      }
      const nextP2 = matched.platform ?? prev.leg2Platform;
      return {
        ...prev,
        leg2ServiceId: matched.serviceId,
        leg2LineName: matched.lineName,
        leg2Origin: matched.origin,
        leg1Destination: matched.origin,
        leg2Destination: matched.destination,
        leg2ScheduledTime: nextIso,
        leg2Platform: nextP2,
        platformRelation: inferPlatformRelation(prev.leg1Platform, nextP2)
      };
    });
  };

  const handleTimeChange = (leg: 1 | 2, timeStr: string) => {
    const currentIso = leg === 1 ? values.leg1ScheduledTime : values.leg2ScheduledTime;
    const dateKey = isoToIstDateKey(currentIso);
    const nextIso = istDateAndTimeToIso(dateKey, timeStr);
    updateField(leg === 1 ? "leg1ScheduledTime" : "leg2ScheduledTime", nextIso);
  };

  const handleToggleDateChip = (leg: 1 | 2) => {
    const todayKey = getIstDateKey();
    const tomorrowKey = getIstDateKey(Date.now() + 24 * 60 * 60_000);
    const currentIso = leg === 1 ? values.leg1ScheduledTime : values.leg2ScheduledTime;
    const currentDateKey = isoToIstDateKey(currentIso);
    const currentTime = isoToIstTimeInput(currentIso) || "06:30";
    const nextDateKey = currentDateKey === todayKey ? tomorrowKey : todayKey;
    updateField(
      leg === 1 ? "leg1ScheduledTime" : "leg2ScheduledTime",
      istDateAndTimeToIso(nextDateKey, currentTime)
    );
  };

  const handleSuggestDeparture = () => {
    if (!values.leg1ScheduledTime) {
      return;
    }
    const suggested = addMinutesToIsoIst(values.leg1ScheduledTime, 25);
    if (suggested) {
      updateField("leg2ScheduledTime", suggested);
    }
  };

  const handleSelectScenario = (scenario: ScenarioPreset) => {
    const validOrEmptyEmail = errors.alertEmail ? "" : values.alertEmail;
    setValues(scenarioToFormValues(scenario, validOrEmptyEmail));
    setErrors({});
  };

  const handleResetCustom = () => {
    setValues(journeyToFormValues(activeJourney, { alertEmail: values.alertEmail }));
    setErrors({});
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationErrors = validateJourneyForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      if (POPOVER_FIELDS.some((field) => Boolean(validationErrors[field]))) {
        setSettingsOpen(true);
      }
      return;
    }

    setErrors({});
    const payload = buildCreateTripPayload(values, allScenarios);
    await onSubmitPayload(payload);
  };

  const errProp = (msg: string | undefined) => (msg ? { error: msg } : {});

  const leg1DateKey = isoToIstDateKey(values.leg1ScheduledTime);
  const leg2DateKey = isoToIstDateKey(values.leg2ScheduledTime);

  return (
    <form
      id="plan-trip-form"
      noValidate
      onSubmit={(e) => void handleSubmit(e)}
      className="fm-stack fm-stack--compact"
    >
      <div className="fm-planner-header">
        <div>
          <h2 className="fm-section-title">Check your train transfer</h2>
          <p className="fm-field__hint">
            Enter your two trains and transfer station in India time.
          </p>
        </div>

        <div className="fm-settings-anchor" ref={settingsWrapRef}>
          <button
            type="button"
            className="fm-icon-btn"
            aria-label="Buffer & platform settings"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((prev) => !prev)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>

          {settingsOpen ? (
            <div className="fm-popover" role="dialog" aria-label="Buffer & platform settings">
              <div className="fm-popover__header">
                <h3 className="fm-popover__title">Buffer &amp; platform settings</h3>
                <button
                  type="button"
                  className="fm-text-action"
                  onClick={() => setSettingsOpen(false)}
                >
                  Done
                </button>
              </div>
              <div className="fm-stack fm-stack--compact">
                <div className="fm-sim-grid">
                  <Input
                    label="Extra Transfer Buffer (min)"
                    type="number"
                    min={0}
                    value={values.userBufferMin}
                    {...errProp(errors.userBufferMin)}
                    onChange={(e) => updateField("userBufferMin", e.target.value)}
                  />
                  <Input
                    label="Current Delay (min)"
                    type="number"
                    min={0}
                    value={values.leg1EstimatedDelayMin}
                    {...errProp(errors.leg1EstimatedDelayMin)}
                    onChange={(e) => updateField("leg1EstimatedDelayMin", e.target.value)}
                  />
                </div>
                <Select
                  label="Platform Change"
                  value={values.platformRelation}
                  {...errProp(errors.platformRelation)}
                  onChange={(e) =>
                    updateField("platformRelation", e.target.value as PlatformRelation)
                  }
                  options={[
                    { value: "same", label: "Same platform (+3 min)" },
                    { value: "different", label: "Different platforms (+8 min)" },
                    { value: "unknown", label: "Not sure (+10 min)" }
                  ]}
                />
                <div className="fm-sim-grid">
                  <Input
                    label="Arrival Platform (optional)"
                    value={values.leg1Platform}
                    placeholder="e.g. 2"
                    {...errProp(errors.leg1Platform)}
                    onChange={(e) => updateField("leg1Platform", e.target.value)}
                  />
                  <Input
                    label="Departure Platform (optional)"
                    value={values.leg2Platform}
                    placeholder="e.g. 4"
                    {...errProp(errors.leg2Platform)}
                    onChange={(e) => updateField("leg2Platform", e.target.value)}
                  />
                </div>
                <Input
                  label="Email for Delay Alerts (optional)"
                  type="email"
                  placeholder="you@example.com"
                  value={values.alertEmail}
                  hint="Optional — saved with your trip. In demo mode, alerts are logged locally rather than sent as live emails."
                  {...errProp(errors.alertEmail)}
                  onChange={(e) => updateField("alertEmail", e.target.value)}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Vertical Journey Timeline: From -> Transfer -> Destination */}
      <div className="fm-journey-timeline">
        {/* Stop 1: Origin */}
        <div className="fm-timeline-stop">
          <div className="fm-timeline-rail" aria-hidden="true">
            <span className="fm-timeline-dot fm-timeline-dot--origin" />
            <span className="fm-timeline-line" />
          </div>
          <div className="fm-timeline-content">
            <div className="fm-stop-header">
              <StationCombobox
                label="From Station"
                value={values.leg1Origin}
                disallowedStations={[values.leg1Destination, values.leg2Destination]}
                {...errProp(errors.leg1Origin)}
                onChange={(name) => updateField("leg1Origin", name)}
              />
              <button
                type="button"
                className="fm-swap-btn"
                aria-label="Swap From and Destination stations"
                title="Swap From and Destination"
                onClick={handleSwapEndpoints}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
                </svg>
              </button>
            </div>

            {/* Train 1 attached to Leg 1 */}
            <div className="fm-leg-fields">
              <div className="fm-leg-fields__row">
                <div className="fm-field">
                  <label className="fm-field__label" htmlFor="leg1-train-id">
                    Train 1 Number
                  </label>
                  <input
                    id="leg1-train-id"
                    list={leg1TrainListId}
                    className="fm-field__control fm-mono-data"
                    placeholder="FM-165"
                    value={values.leg1ServiceId}
                    aria-invalid={errors.leg1ServiceId ? "true" : undefined}
                    onChange={(e) => handleTrainIdChange(1, e.target.value)}
                  />
                  <datalist id={leg1TrainListId}>
                    {TRAIN_CATALOG.filter((t) => t.leg === 1).map((t) => (
                      <option key={t.serviceId} value={t.serviceId}>
                        {t.lineName} ({t.origin} → {t.destination})
                      </option>
                    ))}
                  </datalist>
                  {errors.leg1ServiceId ? (
                    <p className="fm-field__error" role="alert">
                      {errors.leg1ServiceId}
                    </p>
                  ) : null}
                </div>

                <Input
                  label="Train 1 Name"
                  placeholder="Kaveri Express"
                  value={values.leg1LineName}
                  {...errProp(errors.leg1LineName)}
                  onChange={(e) => updateField("leg1LineName", e.target.value)}
                />

                <div className="fm-field">
                  <label className="fm-field__label" htmlFor="leg1-arrival-time">
                    Arrives at Transfer
                  </label>
                  <div className="fm-time-row">
                    <input
                      id="leg1-arrival-time"
                      type="time"
                      className="fm-field__control fm-mono-data"
                      value={isoToIstTimeInput(values.leg1ScheduledTime)}
                      aria-invalid={errors.leg1ScheduledTime ? "true" : undefined}
                      onChange={(e) => handleTimeChange(1, e.target.value)}
                    />
                    <button
                      type="button"
                      className="fm-date-chip"
                      onClick={() => handleToggleDateChip(1)}
                      title="Toggle Today / Tomorrow"
                    >
                      {getIstDateChipLabel(leg1DateKey)}
                    </button>
                  </div>
                  {errors.leg1ScheduledTime ? (
                    <p className="fm-field__error" role="alert">
                      {errors.leg1ScheduledTime}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stop 2: Transfer */}
        <div className="fm-timeline-stop">
          <div className="fm-timeline-rail" aria-hidden="true">
            <span className="fm-timeline-dot fm-timeline-dot--transfer" />
            <span className="fm-timeline-line" />
          </div>
          <div className="fm-timeline-content">
            <StationCombobox
              label="Transfer Station"
              value={values.leg1Destination}
              hint="Where you switch from Train 1 to Train 2"
              disallowedStations={[values.leg1Origin, values.leg2Destination]}
              {...errProp(errors.leg1Destination ?? errors.leg2Origin)}
              onChange={(name) => updateField("leg1Destination", name)}
            />

            {/* Train 2 attached to Leg 2 */}
            <div className="fm-leg-fields">
              <div className="fm-leg-fields__row">
                <div className="fm-field">
                  <label className="fm-field__label" htmlFor="leg2-train-id">
                    Train 2 Number
                  </label>
                  <input
                    id="leg2-train-id"
                    list={leg2TrainListId}
                    className="fm-field__control fm-mono-data"
                    placeholder="FM-268"
                    value={values.leg2ServiceId}
                    aria-invalid={errors.leg2ServiceId ? "true" : undefined}
                    onChange={(e) => handleTrainIdChange(2, e.target.value)}
                  />
                  <datalist id={leg2TrainListId}>
                    {TRAIN_CATALOG.filter((t) => t.leg === 2).map((t) => (
                      <option key={t.serviceId} value={t.serviceId}>
                        {t.lineName} ({t.origin} → {t.destination})
                      </option>
                    ))}
                  </datalist>
                  {errors.leg2ServiceId ? (
                    <p className="fm-field__error" role="alert">
                      {errors.leg2ServiceId}
                    </p>
                  ) : null}
                </div>

                <Input
                  label="Train 2 Name"
                  placeholder="Western Ghats Express"
                  value={values.leg2LineName}
                  {...errProp(errors.leg2LineName)}
                  onChange={(e) => updateField("leg2LineName", e.target.value)}
                />

                <div className="fm-field">
                  <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                    <label className="fm-field__label" htmlFor="leg2-departure-time">
                      Departs Transfer
                    </label>
                    <button
                      type="button"
                      className="fm-suggest-btn"
                      onClick={handleSuggestDeparture}
                    >
                      Suggest departure
                    </button>
                  </div>
                  <div className="fm-time-row">
                    <input
                      id="leg2-departure-time"
                      type="time"
                      className="fm-field__control fm-mono-data"
                      value={isoToIstTimeInput(values.leg2ScheduledTime)}
                      aria-invalid={errors.leg2ScheduledTime ? "true" : undefined}
                      onChange={(e) => handleTimeChange(2, e.target.value)}
                    />
                    <button
                      type="button"
                      className="fm-date-chip"
                      onClick={() => handleToggleDateChip(2)}
                      title="Toggle Today / Tomorrow"
                    >
                      {getIstDateChipLabel(leg2DateKey)}
                    </button>
                  </div>
                  {errors.leg2ScheduledTime ? (
                    <p className="fm-field__error" role="alert">
                      {errors.leg2ScheduledTime}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stop 3: Destination */}
        <div className="fm-timeline-stop fm-timeline-stop--last">
          <div className="fm-timeline-rail" aria-hidden="true">
            <span className="fm-timeline-dot fm-timeline-dot--dest" />
          </div>
          <div className="fm-timeline-content">
            <StationCombobox
              label="Final Destination"
              value={values.leg2Destination}
              disallowedStations={[values.leg1Origin, values.leg1Destination]}
              {...errProp(errors.leg2Destination)}
              onChange={(name) => updateField("leg2Destination", name)}
            />
          </div>
        </div>
      </div>

      {serverError ? (
        <ErrorState
          title="Could not check connection"
          message={serverError}
        />
      ) : null}

      <div className="fm-submit-stack">
        <Button type="submit" variant="primary" className="fm-btn--full" loading={creating}>
          {creating ? "Checking fog conditions..." : "Check Connection"}
        </Button>
        {onCancel ? (
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
        ) : null}
      </div>

      {/* Bottom muted developer/testing presets */}
      <section className="fm-demo-presets" aria-label="Demo presets for testing">
        <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
          <span className="fm-demo-presets__label">Demo presets (for testing / judges)</span>
          <button
            type="button"
            className="fm-text-action"
            onClick={handleResetCustom}
          >
            Reset to current route
          </button>
        </div>
        <div className="fm-preset-grid">
          {allScenarios.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              className="fm-preset-chip"
              aria-pressed={values.selectedPresetId === scenario.id}
              onClick={() => handleSelectScenario(scenario)}
            >
              <span>{scenario.title}</span>
              <Badge tone={scenario.expectedState} />
            </button>
          ))}
        </div>
        {selectedScenario ? (
          <p className="fm-field__hint">{selectedScenario.description}</p>
        ) : null}
      </section>
    </form>
  );
}
