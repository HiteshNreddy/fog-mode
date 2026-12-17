import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Badge,
  Button,
  Card,
  Dropdown,
  ErrorState,
  Modal,
  RevealOnScroll,
  WinterLoader
} from "../src/components";
import { resolveCursorVariant } from "../src/components/WinterCursor";
import { MOTION_TOKENS, runViewTransition } from "../src/lib/motion";

describe("Milestone 4.4 animation system and interactive primitives", () => {
  it("exports centralized motion tokens and executes view transition fallback", () => {
    expect(MOTION_TOKENS.durations.fastMs).toBeLessThan(MOTION_TOKENS.durations.moderateMs);
    expect(MOTION_TOKENS.staggerStepMs).toBeGreaterThan(0);

    let called = false;
    runViewTransition(() => {
      called = true;
    });
    expect(called).toBe(true);
  });

  it("handles AbortError cancellations from overlapping View Transitions without unhandled rejections", async () => {
    const abortErr = Object.assign(new Error("Transition was skipped"), { name: "AbortError" });
    let skipCount = 0;
    const prevDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      startViewTransition: (cb: () => void) => {
        cb();
        return {
          finished: Promise.reject(abortErr),
          ready: Promise.reject(abortErr),
          skipTransition: () => {
            skipCount += 1;
          }
        };
      }
    };

    try {
      let clicks = 0;
      runViewTransition(() => {
        clicks += 1;
      });
      runViewTransition(() => {
        clicks += 1;
      });
      await new Promise((r) => setTimeout(r, 15));
      expect(clicks).toBe(2);
      expect(skipCount).toBe(1);
    } finally {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  });

  it("renders Button loading, success, error states and Badge transition keys", () => {
    const html = renderToStaticMarkup(
      <div>
        <Button loading>Submitting</Button>
        <Button feedback="success">Confirmed</Button>
        <Button feedback="error">Failed</Button>
        <Badge tone="SAFE" />
        <Badge tone="AT_RISK" />
        <Badge tone="MISSED" />
      </div>
    );

    expect(html).toContain("fm-btn__spinner");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-feedback="success"');
    expect(html).toContain('data-feedback="error"');
    expect(html).toContain('data-state-key="SAFE"');
    expect(html).toContain('data-state-key="AT_RISK"');
    expect(html).toContain('data-state-key="MISSED"');
  });

  it("renders RevealOnScroll, Modal, Dropdown, Card exit state, ErrorState retry, and WinterLoader", () => {
    const html = renderToStaticMarkup(
      <div>
        <RevealOnScroll staggerIndex={2} variant="scale">
          <Card exiting staggerIndex={1}>
            Content
          </Card>
        </RevealOnScroll>
        <Dropdown
          label="Scenario"
          options={[
            { id: "safe", label: "Clear Morning", tag: "SAFE" },
            { id: "risk", label: "Fog Delay", tag: "AT_RISK" }
          ]}
          onSelect={() => {}}
        />
        <Modal open title="Custom Journey" subtitle="DEMO_SIMULATED" onClose={() => {}}>
          <p>Modal body</p>
        </Modal>
        <ErrorState
          title="Load failed"
          message="Retry needed"
          retryLabel="Retry"
          retrying
          onRetry={() => {}}
        />
        <WinterLoader onComplete={() => {}} />
      </div>
    );

    expect(html).toContain("fm-reveal--scale");
    expect(html).toContain('data-exiting="true"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("Custom Journey");
    expect(html).toContain("fm-modal-dialog");
    expect(html).toContain("fm-loader-overlay");
    expect(html).toContain("DEMO_SIMULATED");
    expect(html).toContain("/art/loader-snowflake.png");
    expect(html).toContain("/art/train-desktop-flow.png");
  });

  it("maps cursor target elements to semantic cursor variants safely", () => {
    expect(resolveCursorVariant(null)).toBe("default");
  });
});
