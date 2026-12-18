import { useEffect, useState } from "react";
import type {
  CreateTripRequest,
  JourneyInput,
  PlatformRelation,
  ScenarioPreset
} from "@fog-mode/shared";
import { getApiConfiguration } from "../lib/fogModeApi";
import {
  buildCreateTripPayload,
  createRelativeDemoJourney,
  INDIAN_CORRIDOR_SCENARIO,
  inferPlatformRelation,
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
import { Modal } from "./Modal";

export interface JourneyCreatorModalProps {
  readonly open: boolean;
  readonly hasActiveTrip?: boolean;
  readonly activeJourney: JourneyInput;
  readonly activeAlertEmail?: string;
  readonly scenarios: readonly ScenarioPreset[];
  readonly creating: boolean;
  readonly serverError: string | null;
  readonly onClose: () => void;
  readonly onSubmitPayload: (payload: CreateTripRequest) => Promise<boolean>;
}

export function JourneyCreatorModal({
  open,
  hasActiveTrip = false,
  activeJourney,
  activeAlertEmail = "",
  scenarios,
  creating,
  serverError,
  onClose,
  onSubmitPayload
}: JourneyCreatorModalProps): React.JSX.Element {
  const apiConfig = getApiConfiguration();
  const resolveDefaultJourney = () =>
    hasActiveTrip ? activeJourney : createRelativeDemoJourney().journey;

  const [values, setValues] = useState<JourneyFormValues>(() =>
    journeyToFormValues(resolveDefaultJourney(), { alertEmail: activeAlertEmail })
  );
  const [errors, setErrors] = useState<JourneyFormErrors>({});

  useEffect(() => {
    if (open) {
      setValues(journeyToFormValues(resolveDefaultJourney(), { alertEmail: activeAlertEmail }));
      setErrors({});
    }
  }, [open, hasActiveTrip, activeJourney, activeAlertEmail]);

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

      if (field === "leg1Destination" && prev.leg2Origin === prev.leg1Destination) {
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
      return;
    }

    setErrors({});
    const payload = buildCreateTripPayload(values, allScenarios);
    const ok = await onSubmitPayload(payload);
    if (ok) {
      onClose();
    }
  };

  const errProp = (msg: string | undefined) => (msg ? { error: msg } : {});

  return (
    <Modal
      open={open}
      title="Create or Customize Two-Train Journey"
      subtitle="POST /trips · DEMO_SIMULATED"
      onClose={onClose}
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="fm-stack fm-stack--compact">
        {/* Scenario presets from GET /api/scenarios */}
        <section className="fm-form-section" aria-label="Scenario presets">
          <div className="fm-inline-cluster" style={{ justifyContent: "space-between" }}>
            <span className="fm-section-kicker">Scenario Presets · DEMO_SIMULATED</span>
            <button
              type="button"
              className="fm-text-action"
              onClick={handleResetCustom}
            >
              Reset to active route
            </button>
          </div>
          {allScenarios.length > 0 ? (
            <>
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
                    <Badge tone={scenario.expectedState} label={scenario.expectedState} />
                  </button>
                ))}
              </div>
              {selectedScenario ? (
                <p className="fm-field__hint">
                  Loaded DEMO_SIMULATED preset: {selectedScenario.description} You can edit any field below before creating the trip.
                </p>
              ) : (
                <p className="fm-field__hint">
                  Select a DEMO_SIMULATED scenario above to pre-fill historical fixtures, or edit the current-relative custom fields below.
                </p>
              )}
            </>
          ) : (
            <p className="fm-field__hint">
              Scenario presets will appear here when `{apiConfig.isRemote ? "GET /scenarios" : "/api/scenarios"}` responds. Custom fields below work directly with the {apiConfig.isRemote ? "AWS" : "local"} backend.
            </p>
          )}
        </section>

        {/* Leg 1: Incoming train */}
        <section className="fm-form-section" aria-label="Leg 1 incoming train">
          <span className="fm-section-kicker">Leg 1 · Incoming Train</span>
          <div className="fm-sim-grid">
            <Input
              label="Leg 1 Origin Station"
              value={values.leg1Origin}
              {...errProp(errors.leg1Origin)}
              onChange={(e) => updateField("leg1Origin", e.target.value)}
            />
            <Input
              label="Transfer Station (Leg 1 Arrival)"
              value={values.leg1Destination}
              {...errProp(errors.leg1Destination)}
              onChange={(e) => updateField("leg1Destination", e.target.value)}
            />
          </div>
          <div className="fm-sim-grid">
            <Input
              label="Leg 1 Service ID"
              value={values.leg1ServiceId}
              {...errProp(errors.leg1ServiceId)}
              onChange={(e) => updateField("leg1ServiceId", e.target.value)}
            />
            <Input
              label="Leg 1 Train / Line Name"
              value={values.leg1LineName}
              {...errProp(errors.leg1LineName)}
              onChange={(e) => updateField("leg1LineName", e.target.value)}
            />
          </div>
          <Input
            label="Leg 1 Scheduled Arrival (ISO-8601 w/ TZ)"
            value={values.leg1ScheduledTime}
            hint="Timezone offset required, e.g. 2026-12-17T06:30:00+05:30 or 2026-12-17T08:30:00Z"
            {...errProp(errors.leg1ScheduledTime)}
            onChange={(e) => updateField("leg1ScheduledTime", e.target.value)}
          />
          <div className="fm-sim-grid">
            <Input
              label="Leg 1 Estimated Delay (min)"
              type="number"
              min={0}
              value={values.leg1EstimatedDelayMin}
              {...errProp(errors.leg1EstimatedDelayMin)}
              onChange={(e) => updateField("leg1EstimatedDelayMin", e.target.value)}
            />
            <Input
              label="Leg 1 Platform (optional)"
              value={values.leg1Platform}
              placeholder="e.g. 2"
              {...errProp(errors.leg1Platform)}
              onChange={(e) => updateField("leg1Platform", e.target.value)}
            />
          </div>
        </section>

        {/* Leg 2: Connecting train */}
        <section className="fm-form-section" aria-label="Leg 2 connecting train">
          <span className="fm-section-kicker">Leg 2 · Connecting Train</span>
          <div className="fm-sim-grid">
            <Input
              label="Transfer Station (Leg 2 Departure)"
              value={values.leg2Origin}
              {...errProp(errors.leg2Origin)}
              onChange={(e) => updateField("leg2Origin", e.target.value)}
            />
            <Input
              label="Destination Station"
              value={values.leg2Destination}
              {...errProp(errors.leg2Destination)}
              onChange={(e) => updateField("leg2Destination", e.target.value)}
            />
          </div>
          <div className="fm-sim-grid">
            <Input
              label="Leg 2 Service ID"
              value={values.leg2ServiceId}
              {...errProp(errors.leg2ServiceId)}
              onChange={(e) => updateField("leg2ServiceId", e.target.value)}
            />
            <Input
              label="Leg 2 Train / Line Name"
              value={values.leg2LineName}
              {...errProp(errors.leg2LineName)}
              onChange={(e) => updateField("leg2LineName", e.target.value)}
            />
          </div>
          <div className="fm-sim-grid">
            <Input
              label="Leg 2 Scheduled Departure (ISO-8601 w/ TZ)"
              value={values.leg2ScheduledTime}
              {...errProp(errors.leg2ScheduledTime)}
              onChange={(e) => updateField("leg2ScheduledTime", e.target.value)}
            />
            <Input
              label="Leg 2 Platform (optional)"
              value={values.leg2Platform}
              placeholder="e.g. 4"
              {...errProp(errors.leg2Platform)}
              onChange={(e) => updateField("leg2Platform", e.target.value)}
            />
          </div>
        </section>

        {/* Journey settings */}
        <section className="fm-form-section" aria-label="Journey settings">
          <span className="fm-section-kicker">Transfer &amp; Alert Settings</span>
          <div className="fm-sim-grid">
            <Input
              label="Personal Buffer (min)"
              type="number"
              min={0}
              value={values.userBufferMin}
              {...errProp(errors.userBufferMin)}
              onChange={(e) => updateField("userBufferMin", e.target.value)}
            />
            <Select
              label="Platform Relationship"
              value={values.platformRelation}
              {...errProp(errors.platformRelation)}
              onChange={(e) =>
                updateField("platformRelation", e.target.value as PlatformRelation)
              }
              options={[
                { value: "same", label: "Same platform (+3m)" },
                { value: "different", label: "Different platforms (+8m)" },
                { value: "unknown", label: "Unknown (+10m)" }
              ]}
            />
          </div>
          <Input
            label="Alert Email (optional)"
            type="email"
            placeholder="traveller@fogmode.demo"
            value={values.alertEmail}
            hint="Optional — alerts are always logged locally in Stage C without live email delivery."
            {...errProp(errors.alertEmail)}
            onChange={(e) => updateField("alertEmail", e.target.value)}
          />
        </section>

        {serverError ? (
          <ErrorState
            title="Trip creation failed"
            message={serverError}
          />
        ) : null}

        <div className="fm-inline-cluster" style={{ justifyContent: "flex-end" }}>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={creating}>
            {creating ? "Creating trip…" : "Create Tracked Trip"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
