import { useState } from "react";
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
  { name: "Midnight Navy", token: "--fm-color-primary", hex: "#091529" },
  { name: "Winter Sky", token: "--fm-sky-top", hex: "#B3DDFA" },
  { name: "Electric Blue", token: "--fm-color-accent", hex: "#155EEF" },
  { name: "Pure Snow Canvas", token: "--fm-bg-canvas", hex: "#FFFFFF" },
  { name: "Soft Ice Band", token: "--fm-bg-soft-band", hex: "#F4F8FC" },
  { name: "Warm Chai Accent", token: "--fm-chai-accent", hex: "#A6541C" }
] as const;

export interface DesignSpecimenProps {
  readonly showBackdrop?: boolean;
}

export function DesignSpecimen({
  showBackdrop = true
}: DesignSpecimenProps = {}): React.JSX.Element {
  const [sampleBuffer, setSampleBuffer] = useState("4");
  const [samplePlatform, setSamplePlatform] = useState("different");
  const [errorPreviewNote, setErrorPreviewNote] = useState(
    "Simulated telemetry endpoint unreachable in offline specimen check."
  );
  const [buttonLoading, setButtonLoading] = useState(false);
  const [buttonFeedback, setButtonFeedback] = useState<ButtonFeedback>("idle");
  const [dropdownChoice, setDropdownChoice] = useState("same");
  const [specimenModalOpen, setSpecimenModalOpen] = useState(false);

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
              <span className="fm-sky-pill fm-sky-pill--chai">DESIGN SPECIMEN</span>
            </div>
            <div className="fm-headline-block">
              <h1 className="fm-hero-display">Editorial Winter Tokens &amp; Primitives</h1>
            </div>
            <p className="fm-hero-summary">
              Interactive visual reference for Milestone 4.4 motion tokens, semantic badges,
              accessible form inputs, modals, dropdowns, and resilience states.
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
                  kicker="Color Tokens"
                  title="Winter Dispatch Palette"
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
                            <p className="fm-reason-item__title">{swatch.name}</p>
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
                    kicker="Interactive Controls"
                    title="Buttons, Dropdown, Modal & Badges"
                  />
                  <div className="fm-stack fm-stack--compact">
                    <div className="fm-inline-cluster">
                      <Button variant="primary" loading={buttonLoading} feedback={buttonFeedback} onClick={handleTestSpinner}>
                        {buttonLoading ? "Processing…" : buttonFeedback === "success" ? "Confirmed" : "Primary Action"}
                      </Button>
                      <Button variant="secondary" onClick={() => setSpecimenModalOpen(true)}>
                        Open Modal
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => {
                          setButtonFeedback("error");
                          window.setTimeout(() => setButtonFeedback("idle"), 500);
                        }}
                      >
                        Destructive
                      </Button>
                      <Button variant="primary" disabled>
                        Disabled
                      </Button>
                    </div>
                    <div className="fm-inline-cluster">
                      <Dropdown
                        label="Transfer Rule Preset"
                        selectedId={dropdownChoice}
                        onSelect={setDropdownChoice}
                        options={[
                          { id: "same", label: "Same platform", tag: "+3m" },
                          { id: "different", label: "Different platforms", tag: "+8m" },
                          { id: "unknown", label: "Unknown platform", tag: "+10m" }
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
                        detail="1 min old"
                      />
                      <StatusIndicator
                        tone="stale"
                        label="STALE DATA"
                        detail="24 min old"
                      />
                    </div>
                  </div>
                </Card>
              </RevealOnScroll>

              <RevealOnScroll staggerIndex={2}>
                <Card tone="paper">
                  <SectionHeading
                    as="h2"
                    kicker="Form Primitives"
                    title="Accessible Input & Select"
                  />
                  <div className="fm-stack fm-stack--compact">
                    <Input
                      label="Transfer Buffer (minutes)"
                      type="number"
                      min={0}
                      value={sampleBuffer}
                      onChange={(event) => setSampleBuffer(event.target.value)}
                      hint="Minimum walking cushion added on top of platform transfer rules."
                    />
                    <Select
                      label="Platform Relationship"
                      value={samplePlatform}
                      onChange={(event) => setSamplePlatform(event.target.value)}
                      options={[
                        { value: "same", label: "Same platform (+3 min)" },
                        { value: "different", label: "Different platforms (+8 min)" },
                        { value: "unknown", label: "Unknown platform (+10 min)" }
                      ]}
                    />
                    <Input
                      label="Notification Email (Validation Preview)"
                      type="email"
                      defaultValue="invalid-address"
                      error="Enter a valid email address for state-transition alerts."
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
                  kicker="Resilience States"
                  title="Loading, Empty, and Error Components"
                />
                <div className="fm-grid-3" id="feedback-heading">
                  <LoadingState label="Loading simulated connection assessment" />
                  <EmptyState
                    title="No tracked trips yet"
                    description="Select a winter scenario or enter two connecting trains to inspect transfer risk."
                    actionLabel="Load Sample Route"
                    onAction={() => setErrorPreviewNote("Sample route action triggered locally.")}
                  />
                  <ErrorState
                    title="Connection check unavailable"
                    message={errorPreviewNote}
                    retryLabel="Retry check"
                    onRetry={() =>
                      setErrorPreviewNote(
                        "Retry clicked in static specimen (connect backend :3001 for live evaluation)."
                      )
                    }
                  />
                </div>
              </section>
            </RevealOnScroll>
          </div>
        </div>
      </div>

      <Modal
        open={specimenModalOpen}
        title="Winter Dispatch Motion Specimen"
        subtitle="ACCESSIBLE ANIMATED MODAL"
        onClose={() => setSpecimenModalOpen(false)}
      >
        <p className="fm-editorial-copy">
          Modals enter with backdrop fade + spring scale/slide, restore focus on close,
          dismiss on Escape or backdrop click, and snap cleanly under prefers-reduced-motion.
        </p>
      </Modal>
    </div>
  );
}
