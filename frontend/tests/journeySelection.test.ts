import { describe, expect, it } from "vitest";
import {
  INDIAN_CORRIDOR_SCENARIO,
  buildCreateTripPayload,
  journeyToFormValues,
  validateJourneyForm
} from "../src/lib/journeyForm";
import {
  applyStationChange,
  applyTrainSelection,
  findMismatchedTrain,
  getTrainOptionsForLeg,
  getTransferGuidance,
  swapJourneyEndpoints
} from "../src/lib/journeySelection";

const baseValues = () => journeyToFormValues(INDIAN_CORRIDOR_SCENARIO.journey);
const FIXED_NOW_MS = Date.parse("2026-12-17T06:00:00Z");

function minutesBetween(iso1: string, iso2: string): number {
  return Math.round((Date.parse(iso2) - Date.parse(iso1)) / 60_000);
}

describe("intuitive train and station selection", () => {
  it("adopts a catalog train's details without silently rewriting the traveller's stations", () => {
    const result = applyTrainSelection(baseValues(), 1, "16021");

    expect(result.mismatchedTrain).toBeNull();
    expect(result.values.leg1ServiceId).toBe("16021");
    expect(result.values.leg1LineName).toBe("Kaveri Express");
    expect(result.values.leg1Platform).toBe("2");
    expect(result.values.leg1ScheduledTime).toContain("06:45");
    // Stations remain the traveller's selection.
    expect(result.values.leg1Origin).toBe("Bengaluru City");
    expect(result.values.leg1Destination).toBe("Mysuru Junction");
    expect(result.values.leg2Origin).toBe("Mysuru Junction");
  });

  it("clears train details when the traveller chooses the empty dropdown option", () => {
    const result = applyTrainSelection(baseValues(), 1, "");

    expect(result.values.leg1ServiceId).toBe("");
    expect(result.values.leg1LineName).toBe("");
    expect(result.values.leg1ScheduledTime).toBe("");
    expect(result.values.leg1Platform).toBe("");
    expect(result.mismatchedTrain).toBeNull();
  });

  it("surfaces an explicit mismatch when a chosen train does not serve the segment", () => {
    const result = applyTrainSelection(baseValues(), 1, "16228");

    expect(result.mismatchedTrain?.serviceId).toBe("16228");
    expect(result.values.leg1Origin).toBe("Bengaluru City");
    expect(result.values.leg1Destination).toBe("Mysuru Junction");
    expect(findMismatchedTrain(result.values)?.train.serviceId).toBe("16228");
  });

  it("clears stale train fields and syncs the transfer station when stations change", () => {
    const result = applyStationChange(baseValues(), "leg1Destination", "Hassan Junction");

    expect(result.values.leg1Destination).toBe("Hassan Junction");
    expect(result.values.leg2Origin).toBe("Hassan Junction");
    expect(result.clearedLegs).toEqual([1, 2]);
    expect(result.values.leg1ServiceId).toBe("");
    expect(result.values.leg1LineName).toBe("");
    expect(result.values.leg1ScheduledTime).toBe("");
    expect(result.values.leg1Platform).toBe("");
    expect(result.values.leg2ServiceId).toBe("");
    expect(result.values.leg2LineName).toBe("");
    expect(result.values.leg2ScheduledTime).toBe("");
    expect(result.values.leg2Platform).toBe("");
    expect(findMismatchedTrain(result.values)).toBeNull();
  });

  it("offers only trains serving the selected segment", () => {
    const options = getTrainOptionsForLeg(baseValues(), 1);
    const ids = options.map((train) => train.serviceId);

    expect(ids).toContain("FM-165");
    expect(ids).toContain("16021");
    expect(ids).not.toContain("16228"); // Shivamogga Town → Mysuru Junction
    expect(ids).not.toContain("FM-268"); // leg 2 train

    const afterChange = applyStationChange(baseValues(), "leg1Destination", "Hassan Junction");
    expect(getTrainOptionsForLeg(afterChange.values, 1).map((t) => t.serviceId)).not.toContain(
      "FM-165"
    );
  });

  it("suggests corridor transfers and flags extreme manual detours", () => {
    const guidance = getTransferGuidance(baseValues());
    expect(guidance.suggestedCodes).toContain("HAS");
    expect(guidance.recommendedTransferName).not.toBeNull();
    expect(guidance.isHighDetour).toBe(false);

    const farTransfer = applyStationChange(baseValues(), "leg1Destination", "New Delhi");
    const farGuidance = getTransferGuidance(farTransfer.values);
    expect(farGuidance.isHighDetour).toBe(true);
    expect(farGuidance.detourRatio).toBeGreaterThan(1.6);
  });

  it("swapping endpoints clears stale train details", () => {
    const swapped = swapJourneyEndpoints(baseValues());
    expect(swapped.leg1Origin).toBe("Mangaluru Central");
    expect(swapped.leg2Destination).toBe("Bengaluru City");
    expect(swapped.leg1ServiceId).toBe("");
    expect(swapped.leg2ServiceId).toBe("");
  });
});

describe("distinct journeys reach the API with distinct data", () => {
  it("builds different payloads for different selected train combinations", () => {
    const first = baseValues();
    const second = applyTrainSelection(
      applyTrainSelection(first, 1, "16021").values,
      2,
      "FM-272"
    ).values;

    expect(validateJourneyForm(first)).toEqual({});
    expect(validateJourneyForm(second)).toEqual({});

    const firstPayload = buildCreateTripPayload(first, [], FIXED_NOW_MS);
    const secondPayload = buildCreateTripPayload(second, [], FIXED_NOW_MS);

    expect(firstPayload.journey.leg1.serviceId).toBe("FM-165");
    expect(secondPayload.journey.leg1.serviceId).toBe("16021");
    expect(secondPayload.journey.leg2.serviceId).toBe("FM-272");
    expect(firstPayload.journey.leg1.scheduledTime).not.toBe(
      secondPayload.journey.leg1.scheduledTime
    );
    expect(firstPayload.journey.leg2.scheduledTime).not.toBe(
      secondPayload.journey.leg2.scheduledTime
    );
    // Gap between the legs changes from 21 to 35 minutes, so backend slack differs.
    expect(minutesBetween(firstPayload.journey.leg1.scheduledTime, firstPayload.journey.leg2.scheduledTime)).toBe(21);
    expect(minutesBetween(secondPayload.journey.leg1.scheduledTime, secondPayload.journey.leg2.scheduledTime)).toBe(35);
  });

  it("asks for new train details instead of submitting a train that no longer matches", () => {
    const changed = applyStationChange(baseValues(), "leg1Destination", "Hassan Junction").values;
    const errors = validateJourneyForm(changed);

    expect(errors.leg1ServiceId).toBeTruthy();
    expect(errors.leg2ServiceId).toBeTruthy();
    expect(errors.leg1Destination).toBeUndefined();
    expect(errors.leg2Origin).toBeUndefined();
    expect(findMismatchedTrain(changed)).toBeNull();

    const custom = {
      ...changed,
      leg1ServiceId: "CUSTOM-1",
      leg1LineName: "Custom Express",
      leg1ScheduledTime: "2026-12-17T06:30:00+05:30",
      leg2ServiceId: "CUSTOM-2",
      leg2LineName: "Custom Connecting",
      leg2ScheduledTime: "2026-12-17T07:30:00+05:30"
    };
    expect(validateJourneyForm(custom)).toEqual({});

    const payload = buildCreateTripPayload(custom, [], FIXED_NOW_MS);
    expect(payload.journey.leg1.destination).toBe("Hassan Junction");
    expect(payload.journey.leg2.origin).toBe("Hassan Junction");
  });
});
