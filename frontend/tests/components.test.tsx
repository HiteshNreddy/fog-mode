import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "../src/App";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  SnowfallBackdrop,
  StatusIndicator
} from "../src/components";
import { DesignSpecimen } from "../src/components/DesignSpecimen";

describe("Milestone 4 UI primitives and preview", () => {
  it("renders Button variants and disabled state", () => {
    const html = renderToStaticMarkup(
      <div>
        <Button variant="primary">Save</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="destructive" disabled>
          Remove
        </Button>
      </div>
    );

    expect(html).toContain("fm-btn--primary");
    expect(html).toContain("fm-btn--secondary");
    expect(html).toContain("fm-btn--destructive");
    expect(html).toContain("disabled");
  });

  it("renders semantic SAFE, AT_RISK, and MISSED badges", () => {
    const html = renderToStaticMarkup(
      <div>
        <Badge tone="SAFE" />
        <Badge tone="AT_RISK" />
        <Badge tone="MISSED" />
      </div>
    );

    expect(html).toContain("fm-badge--safe");
    expect(html).toContain("SAFE");
    expect(html).toContain("fm-badge--at-risk");
    expect(html).toContain("AT_RISK");
    expect(html).toContain("fm-badge--missed");
    expect(html).toContain("MISSED");
  });

  it("renders accessible form controls and feedback states", () => {
    const html = renderToStaticMarkup(
      <div>
        <Input
          label="Transfer Buffer"
          hint="Minutes added"
          error="Must be >= 0"
        />
        <Select
          label="Platform"
          options={[
            { value: "same", label: "Same" },
            { value: "different", label: "Different" }
          ]}
        />
        <LoadingState />
        <EmptyState title="Empty" description="Nothing yet" actionLabel="Add" onAction={() => {}} />
        <ErrorState title="Error" message="Failed" onRetry={() => {}} />
        <StatusIndicator mode="DEMO_SIMULATED" label="DEMO_SIMULATED" detail="24 min" />
      </div>
    );

    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Nothing yet");
    expect(html).toContain("DEMO_SIMULATED");
  });

  it("renders the editorial shell, Indian winter preview, and specimen", () => {
    const appHtml = renderToStaticMarkup(<App />);
    expect(appHtml).toContain("Fog Mode");
    expect(appHtml).toContain("DEMO_SIMULATED");
    expect(appHtml).toContain("/branding/wemakedevs-logo.png");
    expect(appHtml).toContain("Built for Winter Hacks");
    expect(appHtml).toContain("Bengaluru City");
    expect(appHtml).toContain("Mysuru Junction");
    expect(appHtml).toContain("Mangaluru Central");
    expect(appHtml).toContain("Kaveri Express");
    expect(appHtml).toContain("Western Ghats Express");
    expect(appHtml).toContain("FM-272");
    expect(appHtml).toContain("fm-panorama");
    expect(appHtml).toContain("/art/train-desktop-flow.png");
    expect(appHtml).toContain("/art/train-mobile.png");
    expect(appHtml).toContain("fm-chai-mascot");
    expect(appHtml).toContain("Skip to main content");
    expect(appHtml).toContain("fm-brand__logo");
    expect(appHtml).not.toContain("WinterMark");

    const specimenHtml = renderToStaticMarkup(<DesignSpecimen />);
    expect(specimenHtml).toContain("Editorial Winter Tokens");
    expect(specimenHtml).toContain("Midnight Navy");
    expect(specimenHtml).toContain("Warm Chai Accent");
  });

  it("renders subtle non-interactive SnowfallBackdrop behind hero content", () => {
    const snowHtml = renderToStaticMarkup(<SnowfallBackdrop />);
    expect(snowHtml).toContain('class="fm-snow-layer"');
    expect(snowHtml).toContain('aria-hidden="true"');
    expect(snowHtml).toContain("fm-snowflake");
    expect(snowHtml).toContain("fm-snowflake--desktop-only");

    const appHtml = renderToStaticMarkup(<App />);
    expect(appHtml).toContain('class="fm-snow-layer"');
    expect(appHtml.indexOf('class="fm-snow-layer"')).toBeLessThan(
      appHtml.indexOf("fm-sky-band__inner")
    );
  });
});
