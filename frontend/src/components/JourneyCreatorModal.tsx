import type {
  CreateTripRequest,
  JourneyInput,
  ScenarioPreset
} from "@fog-mode/shared";
import { useI18n } from "../i18n";
import { JourneyPlannerForm } from "./JourneyPlannerForm";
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
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      title={t("modal.title")}
      subtitle={t("modal.subtitle")}
      onClose={onClose}
    >
      <JourneyPlannerForm
        active={open}
        hasActiveTrip={hasActiveTrip}
        activeJourney={activeJourney}
        activeAlertEmail={activeAlertEmail}
        scenarios={scenarios}
        creating={creating}
        serverError={serverError}
        onCancel={onClose}
        onSubmitPayload={async (payload) => {
          const ok = await onSubmitPayload(payload);
          if (ok) {
            onClose();
          }
          return ok;
        }}
      />
    </Modal>
  );
}
