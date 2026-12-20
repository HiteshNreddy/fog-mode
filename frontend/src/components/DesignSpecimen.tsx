import { useState } from "react";
import { useI18n } from "../i18n";
import { Badge } from "./Badge";
import { Button, type ButtonFeedback } from "./Button";
import { Card, Panel } from "./Card";
import { Dropdown } from "./Dropdown";
import { EmptyState, ErrorState, LoadingState } from "./FeedbackStates";
import { Input, Select } from "./FormControls";
import { Modal } from "./Modal";
import { RevealOnScroll } from "./RevealOnScroll";
import { SectionHeading } from "./SectionHeading";
import { SnowfallBackdrop } from "./SnowfallBackdrop";
import { StatusIndicator } from "./StatusIndicator";
import { WinterLandscape } from "./WinterLandscape";

const PALETTE_SWATCHES = [
  { key: "midnightNavy", token: "--fm-color-primary", hex: "#091529" },
  { key: "winterSky", token: "--fm-sky-top", hex: "#B3DDFA" },
  { key: "electricBlue", token: "--fm-color-accent", hex: "#155EEF" },
  { key: "pureSnow", token: "--fm-bg-canvas", hex: "#FFFFFF" },
  { key: "softIce", token: "--fm-bg-soft-band", hex: "#F4F8FC" },
  { key: "warmChai", token: "--fm-chai-accent", hex: "#A6541C" }
] as const;

export interface DesignSpecimenProps {
  readonly showBackdrop?: boolean;
}

export function DesignSpecimen({
  showBackdrop = true
}: DesignSpecimenProps = {}): React.JSX.Element {
  const { t } = useI18n();
  const [sampleBuffer, setSampleBuffer] = useState("4");
  const [samplePlatform, setSamplePlatform] = useState("different");
  const [errorPreviewMode, setErrorPreviewMode] = useState<"initial" | "sample" | "retried">("initial");
  const [buttonLoading, setButtonLoading] = useState(false);
  const [buttonFeedback, setButtonFeedback] = useState<ButtonFeedback>("idle");
  const [dropdownChoice, setDropdownChoice] = useState("same");
  const [specimenModalOpen, setSpecimenModalOpen] = useState(false);

  const errorPreviewNote =
    errorPreviewMode === "sample"
      ? t("specimen.emptyTriggered")
      : errorPreviewMode === "retried"
        ? t("specimen.errorRetried")
        : t("specimen.errorInitial");

  const handleTestSpinner = () => {
    setButtonLoading(true);
    setButtonFeedback("idle");
    window.setTimeout(() => {
      setButtonLoading(false);
      setButtonFeedback("success");
      window.setTimeout(() => setButtonFeedback("idle"), 1100);
    }, 550);
  };

  return (
    <div>
      <section
        className={
          showBackdrop
            ? "fm-sky-band fm-sky-band--compact"
            : "fm-sky-band fm-sky-band--compact fm-sky-band--persistent"
        }
      >
        {showBackdrop ? <SnowfallBackdrop /> : null}
        <div className="fm-container fm-sky-band__inner">
          <div className="fm-hero-lead">
            <div className="fm-pill-row">
              <span className="fm-sky-pill">DEMO_SIMULATED</span>
              <span className="fm-sky-pill fm-sky-pill--chai">{t("specimen.pill")}</span>
            </div>
            <div className="fm-headline-block">
              <h1 className="fm-hero-display">{t("specimen.heading")}</h1>
            </div>
            <p className="fm-hero-summary">
              {t("specimen.summary")}
            </p>
          </div>
        </div>
        <WinterLandscape showTrain={false} />
      </section>

      <div className="fm-editorial-band">
        <div className="fm-container fm-lower-band">
          <div className="fm-stack">
            <RevealOnScroll>
              <Card tone="paper">
                <SectionHeading
                  as="h2"
                  kicker={t("specimen.paletteKicker")}
                  title={t("specimen.paletteTitle")}
                />
                <div className="fm-grid-3">
                  {PALETTE_SWATCHES.map((swatch, idx) => (
                    <RevealOnScroll key={swatch.token} staggerIndex={idx}>
                      <Panel tone="icy">
                        <div className="fm-swatch-row">
                          <div
                            className="fm-swatch"
                            style={{ backgroundColor: swatch.hex }}
                            aria-hidden="true"
                          />
                          <div>
                            <p className="fm-reason-item__title">{t(`specimen.swatches.${swatch.key}` as const)}</p>
                            <p className="fm-field__hint tabular-nums">
                              {swatch.token} · {swatch.hex}
                            </p>
                          </div>
                        </div>
                      </Panel>
                    </RevealOnScroll>
                  ))}
                </div>
              </Card>
            </RevealOnScroll>

            <div className="fm-grid-2">
              <RevealOnScroll staggerIndex={1}>
                <Card tone="paper">
                  <SectionHeading
                    as="h2"
                    kicker={t("specimen.controlsKicker")}
                    title={t("specimen.controlsTitle")}
                  />
                  <div className="fm-stack fm-stack--compact">
                    <div className="fm-inline-cluster">
                      <Button variant="primary" loading={buttonLoading} feedback={buttonFeedback} onClick={handleTestSpinner}>
                        {buttonLoading ? t("specimen.btnProcessing") : buttonFeedback === "success" ? t("specimen.btnConfirmed") : t("specimen.btnPrimary")}
                      </Button>
                      <Button variant="secondary" onClick={() => setSpecimenModalOpen(true)}>
                        {t("specimen.btnOpenModal")}
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => {
                          setButtonFeedback("error");
                          window.setTimeout(() => setButtonFeedback("idle"), 500);
                        }}
                      >
                        {t("specimen.btnDestructive")}
                      </Button>
                      <Button variant="primary" disabled>
                        {t("specimen.btnDisabled")}
                      </Button>
                    </div>
                    <div className="fm-inline-cluster">
                      <Dropdown
                        label={t("specimen.dropdownLabel")}
                        selectedId={dropdownChoice}
                        onSelect={setDropdownChoice}
                        options={[
                          { id: "same", label: t("specimen.ruleSame"), tag: "+3m" },
                          { id: "different", label: t("specimen.ruleDiff"), tag: "+8m" },
                          { id: "unknown", label: t("specimen.ruleUnknown"), tag: "+10m" }
                        ]}
                      />
                    </div>
                    <div className="fm-inline-cluster">
                      <Badge tone="SAFE" />
                      <Badge tone="AT_RISK" />
                      <Badge tone="MISSED" />
                      <Badge tone="NEUTRAL" />
                    </div>
                    <div className="fm-inline-cluster">
                      <StatusIndicator
                        mode="DEMO_SIMULATED"
                        label="DEMO_SIMULATED"
                        detail={t("specimen.ageMinOld", { min: 1 })}
                      />
                      <StatusIndicator
                        tone="stale"
                        label={t("specimen.statusStale")}
                        detail={t("specimen.ageMinOld", { min: 24 })}
                      />
                    </div>
                  </div>
                </Card>
              </RevealOnScroll>

              <RevealOnScroll staggerIndex={2}>
                <Card tone="paper">
                  <SectionHeading
                    as="h2"
                    kicker={t("specimen.formsKicker")}
                    title={t("specimen.formsTitle")}
                  />
                  <div className="fm-stack fm-stack--compact">
                    <Input
                      label={t("specimen.bufferLabel")}
                      type="number"
                      min={0}
                      value={sampleBuffer}
                      onChange={(event) => setSampleBuffer(event.target.value)}
                      hint={t("specimen.bufferHint")}
                    />
                    <Select
                      label={t("specimen.platformLabel")}
                      value={samplePlatform}
                      onChange={(event) => setSamplePlatform(event.target.value)}
                      options={[
                        { value: "same", label: t("specimen.optSame") },
                        { value: "different", label: t("specimen.optDiff") },
                        { value: "unknown", label: t("specimen.optUnknown") }
                      ]}
                    />
                    <Input
                      label={t("specimen.emailLabel")}
                      type="email"
                      defaultValue="invalid-address"
                      error={t("specimen.emailError")}
                      readOnly
                    />
                  </div>
                </Card>
              </RevealOnScroll>
            </div>

            <RevealOnScroll>
              <section aria-labelledby="feedback-heading">
                <SectionHeading
                  as="h2"
                  kicker={t("specimen.resilienceKicker")}
                  title={t("specimen.resilienceTitle")}
                />
                <div className="fm-grid-3" id="feedback-heading">
                  <LoadingState label={t("specimen.loadingLabel")} />
                  <EmptyState
                    title={t("specimen.emptyTitle")}
                    description={t("specimen.emptyDesc")}
                    actionLabel={t("specimen.emptyAction")}
                    onAction={() => setErrorPreviewMode("sample")}
                  />
                  <ErrorState
                    title={t("specimen.errorTitle")}
                    message={errorPreviewNote}
                    retryLabel={t("specimen.errorRetry")}
                    onRetry={() => setErrorPreviewMode("retried")}
                  />
                </div>
              </section>
            </RevealOnScroll>
          </div>
        </div>
      </div>

      <Modal
        open={specimenModalOpen}
        title={t("specimen.modalTitle")}
        subtitle={t("specimen.modalSubtitle")}
        onClose={() => setSpecimenModalOpen(false)}
      >
        <p className="fm-editorial-copy">
          {t("specimen.modalBody")}
        </p>
      </Modal>
    </div>
  );
}
