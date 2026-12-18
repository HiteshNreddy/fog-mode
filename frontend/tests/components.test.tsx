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
import { StationCombobox } from "../src/components/StationCombobox";
import stationsData from "../src/data/stations.json";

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
    expect(html).toContain("Safe");
    expect(html).toContain("fm-badge--at-risk");
    expect(html).toContain("At Risk");
    expect(html).toContain("fm-badge--missed");
    expect(html).toContain("Missed");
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
    expect(appHtml).toContain("Demo data · Simulated");
    expect(appHtml).toContain("Plan");
    expect(appHtml).toContain("Status");
    expect(appHtml).toContain("Will the fog let you make it?");
    expect(appHtml).toContain("Check your train transfer");
    expect(appHtml).toContain("Demo presets (for testing / judges)");
    expect(appHtml).toContain("Bengaluru City");
    expect(appHtml).toContain("Mysuru Junction");
    expect(appHtml).toContain("Mangaluru Central");
    expect(appHtml).toContain("fm-panorama");
    expect(appHtml).toContain("/art/train-desktop-flow.png");
    expect(appHtml).toContain("/art/train-mobile.png");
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
      appHtml.indexOf("fm-hero-scene__inner")
    );
  });

  it("shares the complete stations.json dataset across From, Transfer, and Final Destination comboboxes", () => {
    const requiredCodes = [
      "SBC",
      "YPR",
      "SMVB",
      "MYS",
      "MYA",
      "HAS",
      "SKLR",
      "MAQ",
      "MAJN",
      "UBL",
      "DWR",
      "BGM",
      "MAS",
      "CBE",
      "ERS"
    ];
    const codes = new Set(stationsData.map((s) => s.code));
    for (const code of requiredCodes) {
      expect(codes.has(code)).toBe(true);
    }

    const fromHtml = renderToStaticMarkup(
      <StationCombobox label="From Station" value="KSR Bengaluru" onChange={() => {}} />
    );
    const transferHtml = renderToStaticMarkup(
      <StationCombobox label="Transfer Station" value="Mysuru Junction" onChange={() => {}} />
    );
    const destHtml = renderToStaticMarkup(
      <StationCombobox label="Final Destination" value="Mangaluru Central" onChange={() => {}} />
    );
    expect(fromHtml).toContain('role="combobox"');
    expect(transferHtml).toContain('role="combobox"');
    expect(destHtml).toContain('role="combobox"');
  });
});
