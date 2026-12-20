import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JourneyPlannerForm } from "../src/components/JourneyPlannerForm";
import { INDIAN_CORRIDOR_SCENARIO } from "../src/lib/journeyForm";

function renderForm(): string {
  return renderToStaticMarkup(
    <JourneyPlannerForm
      activeJourney={INDIAN_CORRIDOR_SCENARIO.journey}
      scenarios={[]}
      creating={false}
      serverError={null}
      onSubmitPayload={async () => true}
    />
  );
}

describe("journey planner selection UI", () => {
  it("offers populated train dropdowns for both legs", () => {
    const html = renderForm();

    expect(html).toContain("<select");
    expect(html).toContain('id="leg1-train-id"');
    expect(html).toContain('id="leg2-train-id"');
    expect(html).toContain('value="16021"');
    expect(html).toContain('value="FM-272"');
    expect(html).toContain("Select a train");
    expect(html).toContain("Enter a custom train number");
  });

  it("places the final destination above the change station", () => {
    const html = renderForm();

    const destinationIndex = html.indexOf("Final destination");
    const transferIndex = html.indexOf("Change station (arrival)");

    expect(destinationIndex).toBeGreaterThan(-1);
    expect(transferIndex).toBeGreaterThan(-1);
    expect(destinationIndex).toBeLessThan(transferIndex);
  });
});
