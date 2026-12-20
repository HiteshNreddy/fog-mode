import { useEffect, useRef, useState } from "react";
import type {
  CreateTripRequest,
  JourneyInput,
  PlatformRelation,
  ScenarioPreset
} from "@fog-mode/shared";
import { localizeStationName, useI18n } from "../i18n";
import { localizeScenario } from "../i18n/backendText";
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
import {
  applyStationChange,
  applyTrainSelection,
  findMismatchedTrain,
  getTrainOptionsForLeg,
  getTransferGuidance,
  swapJourneyEndpoints
} from "../lib/journeySelection";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { ErrorState } from "./FeedbackStates";
import { Input, Select } from "./FormControls";
import { StationCombobox } from "./StationCombobox";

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
  const [customTrainLeg, setCustomTrainLeg] = useState<1 | 2 | null>(null);
  const { locale, t } = useI18n();

  const settingsWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (active) {
      setValues(journeyToFormValues(resolveDefaultJourney(), { alertEmail: activeAlertEmail }));
      setErrors({});
      setSettingsOpen(false);
      setCustomTrainLeg(null);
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
      const updated: JourneyFormValues = {
        ...prev,
        [field]: nextValue,
        selectedPresetId: ""
      };

      if (field === "leg1Destination") {
        return { ...updated, leg2Origin: nextValue as string };
      }

      if (field === "leg1Platform" || field === "leg2Platform") {
        return {
          ...updated,
          platformRelation: inferPlatformRelation(updated.leg1Platform, updated.leg2Platform)
        };
      }

      if (field === "platformRelation") {
        const relation = nextValue as PlatformRelation;
        if (relation === "same") {
          const base = updated.leg1Platform.trim() || "2";
          return { ...updated, leg1Platform: base, leg2Platform: base };
        }
        if (relation === "different") {
          const p1 = updated.leg1Platform.trim() || "2";
          const currentP2 = updated.leg2Platform.trim();
          return {
            ...updated,
            leg1Platform: p1,
            leg2Platform:
              currentP2 && currentP2.toLowerCase() !== p1.toLowerCase()
                ? currentP2
                : p1 === "4"
                  ? "2"
                  : "4"
          };
        }
        return { ...updated, leg1Platform: "", leg2Platform: "" };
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
    setValues((prev) => swapJourneyEndpoints(prev));
    setErrors({});
  };

  const handleTrainIdChange = (leg: 1 | 2, rawId: string) => {
    setValues((prev) => applyTrainSelection(prev, leg, rawId).values);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.leg1ServiceId;
      delete next.leg2ServiceId;
      delete next.platformRelation;
      return next;
    });
  };

  const handleStationChange = (
    field: "leg1Origin" | "leg1Destination" | "leg2Destination",
    stationName: string
  ) => {
    setValues((prev) => applyStationChange(prev, field, stationName).values);
    setErrors({});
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
    setCustomTrainLeg(null);
  };

  const handleResetCustom = () => {
    setValues(journeyToFormValues(activeJourney, { alertEmail: values.alertEmail }));
    setErrors({});
    setCustomTrainLeg(null);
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
  const leg1TrainOptions = getTrainOptionsForLeg(values, 1);
  const leg2TrainOptions = getTrainOptionsForLeg(values, 2);
  const transferGuidance = getTransferGuidance(values);
  const mismatchedTrain = findMismatchedTrain(values);
  const localizedTransferSuggestion = transferGuidance.recommendedTransferName
    ? localizeStationName(transferGuidance.recommendedTransferName, locale)
    : null;

  return (
    <form
      id="plan-trip-form"
      noValidate
      onSubmit={(e) => void handleSubmit(e)}
      className="fm-stack fm-stack--compact"
    >
      <div className="fm-planner-header">
        <div>
          <h2 className="fm-section-title">{t("modal.title")}</h2>
          <p className="fm-field__hint">{t("modal.subtitle")}</p>
        </div>

        <div className="fm-settings-anchor" ref={settingsWrapRef}>
          <button
            type="button"
            className="fm-icon-btn"
            aria-label={t("modal.settingsKicker")}
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((prev) => !prev)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>

          {settingsOpen ? (
            <div className="fm-popover" role="dialog" aria-label={t("modal.settingsKicker")}>
              <div className="fm-popover__header">
                <h3 className="fm-popover__title">{t("modal.settingsKicker")}</h3>
                <button
                  type="button"
                  className="fm-text-action"
                  onClick={() => setSettingsOpen(false)}
                >
                  {t("modal.close")}
                </button>
              </div>
              <div className="fm-stack fm-stack--compact">
                <div className="fm-sim-grid">
                  <Input
                    label={t("modal.userBuffer")}
                    type="number"
                    min={0}
                    value={values.userBufferMin}
                    {...errProp(errors.userBufferMin)}
                    onChange={(e) => updateField("userBufferMin", e.target.value)}
                  />
                  <Input
                    label={t("modal.leg1Delay")}
                    type="number"
                    min={0}
                    value={values.leg1EstimatedDelayMin}
                    {...errProp(errors.leg1EstimatedDelayMin)}
                    onChange={(e) => updateField("leg1EstimatedDelayMin", e.target.value)}
                  />
                </div>
                <Select
                  label={t("modal.platformRelation")}
                  value={values.platformRelation}
                  {...errProp(errors.platformRelation)}
                  onChange={(e) =>
                    updateField("platformRelation", e.target.value as PlatformRelation)
                  }
                  options={[
                    { value: "same", label: t("modal.platformSameOption") },
                    { value: "different", label: t("modal.platformDifferentOption") },
                    { value: "unknown", label: t("modal.platformUnknownOption") }
                  ]}
                />
                <div className="fm-sim-grid">
                  <Input
                    label={t("modal.leg1Platform")}
                    value={values.leg1Platform}
                    placeholder={t("modal.leg1PlatformPlaceholder")}
                    {...errProp(errors.leg1Platform)}
                    onChange={(e) => updateField("leg1Platform", e.target.value)}
                  />
                  <Input
                    label={t("modal.leg2Platform")}
                    value={values.leg2Platform}
                    placeholder={t("modal.leg2PlatformPlaceholder")}
                    {...errProp(errors.leg2Platform)}
                    onChange={(e) => updateField("leg2Platform", e.target.value)}
                  />
                </div>
                <Input
                  label={t("modal.alertEmail")}
                  type="email"
                  placeholder={t("modal.alertEmailPlaceholder")}
                  value={values.alertEmail}
                  hint={t("modal.alertEmailHint")}
                  {...errProp(errors.alertEmail)}
                  onChange={(e) => updateField("alertEmail", e.target.value)}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Endpoints first, then the change station and its two trains */}
      <div className="fm-journey-timeline">
        {/* Stop 1: Origin and final destination */}
        <div className="fm-timeline-stop">
          <div className="fm-timeline-rail" aria-hidden="true">
            <span className="fm-timeline-dot fm-timeline-dot--origin" />
            <span className="fm-timeline-line" />
          </div>
          <div className="fm-timeline-content">
            <div className="fm-stop-header">
              <StationCombobox
                label={t("modal.leg1Origin")}
                value={values.leg1Origin}
                disallowedStations={[values.leg1Destination, values.leg2Destination]}
                {...errProp(errors.leg1Origin)}
                onChange={(name) => handleStationChange("leg1Origin", name)}
              />
              <button
                type="button"
                className="fm-swap-btn"
                aria-label={t("planner.swapStations")}
                title={t("planner.swapStations")}
                onClick={handleSwapEndpoints}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
                </svg>
              </button>
            </div>

            <div className="fm-destination-field">
              <StationCombobox
                label={t("modal.leg2Destination")}
                value={values.leg2Destination}
                disallowedStations={[values.leg1Origin, values.leg1Destination]}
                {...errProp(errors.leg2Destination)}
                onChange={(name) => handleStationChange("leg2Destination", name)}
              />
            </div>

            {/* Train 1 attached to Leg 1 */}
            <div className="fm-leg-fields">
              <div className="fm-leg-fields__row">
                <div className="fm-field">
                  <label className="fm-field__label" htmlFor="leg1-train-id">
                    {t("modal.leg1ServiceId")}
                  </label>
                  {customTrainLeg === 1 ? (
                    <input
                      id="leg1-train-id"
                      className="fm-field__control fm-mono-data"
                      placeholder="FM-165"
                      value={values.leg1ServiceId}
                      aria-invalid={errors.leg1ServiceId ? "true" : undefined}
                      onChange={(e) => handleTrainIdChange(1, e.target.value)}
                    />
                  ) : (
                    <select
                      id="leg1-train-id"
                      className="fm-field__control fm-mono-data"
                      value={
                        leg1TrainOptions.some((train) => train.serviceId === values.leg1ServiceId)
                          ? values.leg1ServiceId
                          : ""
                      }
                      aria-invalid={errors.leg1ServiceId ? "true" : undefined}
                      onChange={(e) => handleTrainIdChange(1, e.target.value)}
                    >
                      <option value="">{t("planner.selectTrain")}</option>
                      {leg1TrainOptions.map((train) => (
                        <option key={train.serviceId} value={train.serviceId}>
                          {train.serviceId} · {train.lineName} ({train.scheduledTime}) ·{" "}
                          {localizeStationName(train.origin, locale)} →{" "}
                          {localizeStationName(train.destination, locale)}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="fm-text-action fm-train-choice__toggle"
                    onClick={() =>
                      setCustomTrainLeg(customTrainLeg === 1 ? null : 1)
                    }
                  >
                    {customTrainLeg === 1
                      ? t("planner.catalogTrainToggle")
                      : t("planner.customTrainToggle")}
                  </button>
                  {leg1TrainOptions.length === 0 ? (
                    <p className="fm-field__hint">{t("planner.customTrainHint")}</p>
                  ) : null}
                  {mismatchedTrain?.leg === 1 ? (
                    <p className="fm-field__warning" role="status">
                      {t("planner.trainRouteMismatch", {
                        serviceId: mismatchedTrain.train.serviceId,
                        origin: localizeStationName(mismatchedTrain.train.origin, locale),
                        destination: localizeStationName(mismatchedTrain.train.destination, locale)
                      })}
                    </p>
                  ) : null}
                  {errors.leg1ServiceId ? (
                    <p className="fm-field__error" role="alert">
                      {errors.leg1ServiceId}
                    </p>
                  ) : null}
                </div>

                <Input
                  label={t("modal.leg1LineName")}
                  placeholder="Kaveri Express"
                  value={values.leg1LineName}
                  {...errProp(errors.leg1LineName)}
                  onChange={(e) => updateField("leg1LineName", e.target.value)}
                />

                <div className="fm-field">
                  <label className="fm-field__label" htmlFor="leg1-arrival-time">
                    {t("planner.arrivesAtTransfer")}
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
                      title={t("planner.toggleDateTitle")}
                    >
                      {(() => {
                        const lbl = getIstDateChipLabel(leg1DateKey);
                        if (lbl === "Today") return t("planner.today");
                        if (lbl === "Tomorrow") return t("planner.tomorrow");
                        return lbl;
                      })()}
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

        {/* Stop 2: Change station */}
        <div className="fm-timeline-stop fm-timeline-stop--last">
          <div className="fm-timeline-rail" aria-hidden="true">
            <span className="fm-timeline-dot fm-timeline-dot--transfer" />
            <span className="fm-timeline-line" />
          </div>
          <div className="fm-timeline-content">
            <StationCombobox
              label={t("modal.leg1Destination")}
              value={values.leg1Destination}
              suggestedCodes={transferGuidance.suggestedCodes}
              disallowedStations={[values.leg1Origin, values.leg2Destination]}
              {...errProp(errors.leg1Destination ?? errors.leg2Origin)}
              warning={
                transferGuidance.isHighDetour && localizedTransferSuggestion
                  ? t("planner.highDetourWarning", { suggestion: localizedTransferSuggestion })
                  : undefined
              }
              onChange={(name) => handleStationChange("leg1Destination", name)}
            />

            {/* Train 2 attached to Leg 2 */}
            <div className="fm-leg-fields">
              <div className="fm-leg-fields__row">
                <div className="fm-field">
                  <label className="fm-field__label" htmlFor="leg2-train-id">
                    {t("modal.leg2ServiceId")}
                  </label>
                  {customTrainLeg === 2 ? (
                    <input
                      id="leg2-train-id"
                      className="fm-field__control fm-mono-data"
                      placeholder="FM-268"
                      value={values.leg2ServiceId}
                      aria-invalid={errors.leg2ServiceId ? "true" : undefined}
                      onChange={(e) => handleTrainIdChange(2, e.target.value)}
                    />
                  ) : (
                    <select
                      id="leg2-train-id"
                      className="fm-field__control fm-mono-data"
                      value={
                        leg2TrainOptions.some((train) => train.serviceId === values.leg2ServiceId)
                          ? values.leg2ServiceId
                          : ""
                      }
                      aria-invalid={errors.leg2ServiceId ? "true" : undefined}
                      onChange={(e) => handleTrainIdChange(2, e.target.value)}
                    >
                      <option value="">{t("planner.selectTrain")}</option>
                      {leg2TrainOptions.map((train) => (
                        <option key={train.serviceId} value={train.serviceId}>
                          {train.serviceId} · {train.lineName} ({train.scheduledTime}) ·{" "}
                          {localizeStationName(train.origin, locale)} →{" "}
                          {localizeStationName(train.destination, locale)}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="fm-text-action fm-train-choice__toggle"
                    onClick={() =>
                      setCustomTrainLeg(customTrainLeg === 2 ? null : 2)
                    }
                  >
                    {customTrainLeg === 2
                      ? t("planner.catalogTrainToggle")
                      : t("planner.customTrainToggle")}
                  </button>
                  {leg2TrainOptions.length === 0 ? (
                    <p className="fm-field__hint">{t("planner.customTrainHint")}</p>
                  ) : null}
                  {mismatchedTrain?.leg === 2 ? (
                    <p className="fm-field__warning" role="status">
                      {t("planner.trainRouteMismatch", {
                        serviceId: mismatchedTrain.train.serviceId,
                        origin: localizeStationName(mismatchedTrain.train.origin, locale),
                        destination: localizeStationName(mismatchedTrain.train.destination, locale)
                      })}
                    </p>
                  ) : null}
                  {errors.leg2ServiceId ? (
                    <p className="fm-field__error" role="alert">
                      {errors.leg2ServiceId}
                    </p>
                  ) : null}
                </div>

                <Input
                  label={t("modal.leg2LineName")}
                  placeholder="Western Ghats Express"
                  value={values.leg2LineName}
                  {...errProp(errors.leg2LineName)}
                  onChange={(e) => updateField("leg2LineName", e.target.value)}
                />

                <div className="fm-field">
                  <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
                    <label className="fm-field__label" htmlFor="leg2-departure-time">
                      {t("planner.departsTransfer")}
                    </label>
                    <button
                      type="button"
                      className="fm-suggest-btn"
                      onClick={handleSuggestDeparture}
                    >
                      {t("planner.suggestDeparture")}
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
                      title={t("planner.toggleDateTitle")}
                    >
                      {(() => {
                        const lbl = getIstDateChipLabel(leg2DateKey);
                        if (lbl === "Today") return t("planner.today");
                        if (lbl === "Tomorrow") return t("planner.tomorrow");
                        return lbl;
                      })()}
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
      </div>

      {serverError ? (
        <ErrorState
          title={t("modal.createFailedTitle")}
          message={serverError}
        />
      ) : null}

      <div className="fm-submit-stack">
        <Button type="submit" variant="primary" className="fm-btn--full" loading={creating}>
          {creating ? t("modal.creating") : t("modal.createSubmit")}
        </Button>
        {onCancel ? (
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
        ) : null}
      </div>

      {/* Bottom muted developer/testing presets */}
      <section className="fm-demo-presets" aria-label={t("modal.presetsAria")}>
        <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
          <span className="fm-demo-presets__label">{t("modal.presetsKicker")}</span>
          <button
            type="button"
            className="fm-text-action"
            onClick={handleResetCustom}
          >
            {t("modal.resetToActive")}
          </button>
        </div>
        <div className="fm-preset-grid">
          {allScenarios.map((scenario) => {
            const loc = localizeScenario(scenario, locale);
            return (
              <button
                key={scenario.id}
                type="button"
                className="fm-preset-chip"
                aria-pressed={values.selectedPresetId === scenario.id}
                onClick={() => handleSelectScenario(scenario)}
              >
                <span>{loc.title}</span>
                <Badge tone={scenario.expectedState} />
              </button>
            );
          })}
        </div>
        {selectedScenario ? (
          <p className="fm-field__hint">{localizeScenario(selectedScenario, locale).description}</p>
        ) : null}
      </section>
    </form>
  );
}
