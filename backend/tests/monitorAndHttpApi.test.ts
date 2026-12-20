import { afterEach, describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  HealthResponse,
  MonitorRunResult,
  SimulateTripResponse,
  TripResponse
} from "@fog-mode/shared";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { createBackendContainer, createHttpDispatcher } from "../src/handlers/httpRouter.js";
import { startLocalServer, type LocalServerInstance } from "../src/handlers/localServer.js";

const serversToClose: LocalServerInstance[] = [];

afterEach(async () => {
  while (serversToClose.length > 0) {
    const instance = serversToClose.pop();
    if (instance) {
      await instance.close();
    }
  }
});

describe("local HTTP API and monitor handler", () => {
  it("serves health, CORS, scenarios, trip CRUD, validation errors, and 404s", async () => {
    const fixedNow = new Date("2026-12-17T08:15:00Z");
    const server = await startLocalServer({
      port: 0,
      corsOrigin: "http://localhost:5173",
      clock: () => fixedNow
    });
    serversToClose.push(server);

    // Health check + CORS
    const healthRes = await fetch(`${server.baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
    const health = (await healthRes.json()) as HealthResponse;
    expect(health.status).toBe("ok");
    expect(health.dataMode).toBe("DEMO_SIMULATED");

    // CORS preflight
    const preflightRes = await fetch(`${server.baseUrl}/trips`, { method: "OPTIONS" });
    expect(preflightRes.status).toBe(204);

    // Missing trip -> 404
    const missingRes = await fetch(`${server.baseUrl}/trips/nonexistent`);
    expect(missingRes.status).toBe(404);
    const missingBody = (await missingRes.json()) as ApiErrorResponse;
    expect(missingBody.error.code).toBe("TRIP_NOT_FOUND");

    // Invalid JSON -> 400
    const badJsonRes = await fetch(`${server.baseUrl}/trips`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json"
    });
    expect(badJsonRes.status).toBe(400);

    // Create trip (Clear Morning -> SAFE)
    const clearPreset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;
    const createRes = await fetch(`${server.baseUrl}/trips`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        journey: clearPreset.journey,
        scenarioId: clearPreset.id,
        alertEmail: "rider@example.com",
        now: clearPreset.now,
        lastUpdateAt: clearPreset.lastUpdateAt
      })
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as TripResponse;
    expect(created.trip.assessment.state).toBe("SAFE");
    expect(created.dataSource.mode).toBe("DEMO_SIMULATED");

    // Retrieve trip by ID
    const getRes = await fetch(`${server.baseUrl}/trips/${created.trip.tripId}`);
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as TripResponse;
    expect(fetched.trip.tripId).toBe(created.trip.tripId);
    expect(fetched.alerts).toHaveLength(0);
  });

  it("simulates delays across SAFE -> AT_RISK -> MISSED -> SAFE with duplicate prevention", async () => {
    const fixedNow = new Date("2026-12-17T08:15:00Z");
    const server = await startLocalServer({
      port: 0,
      clock: () => fixedNow
    });
    serversToClose.push(server);

    const clearPreset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;
    const createRes = await fetch(`${server.baseUrl}/trips`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        journey: clearPreset.journey,
        scenarioId: clearPreset.id,
        alertEmail: "rider@example.com",
        now: clearPreset.now,
        lastUpdateAt: clearPreset.lastUpdateAt
      })
    });
    const created = (await createRes.json()) as TripResponse;
    const tripId = created.trip.tripId;

    // Invalid delay rejected with 400
    const badDelayRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: -4 })
    });
    expect(badDelayRes.status).toBe(400);

    // Clear Morning: arrival 08:30, transferNeeded=7, dep2 08:50, uncertainty=2.
    // delay 12 -> ready 08:49 -> slack=+1 -> worst=-1, best=+3 -> AT_RISK
    const riskRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: 12, feedAgeMin: 1, now: "2026-12-17T08:15:00Z" })
    });
    expect(riskRes.status).toBe(200);
    const riskBody = (await riskRes.json()) as SimulateTripResponse;
    expect(riskBody.trip.assessment.state).toBe("AT_RISK");
    expect(riskBody.alertEmitted?.transitionType).toBe("ESCALATION_TO_AT_RISK");
    expect(riskBody.dataSource.mode).toBe("DEMO_SIMULATED");

    // Repeated AT_RISK simulation -> no duplicate alert
    const repeatRiskRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: 12, feedAgeMin: 1, now: "2026-12-17T08:16:00Z" })
    });
    const repeatRiskBody = (await repeatRiskRes.json()) as SimulateTripResponse;
    expect(repeatRiskBody.trip.assessment.state).toBe("AT_RISK");
    expect(repeatRiskBody.alertEmitted).toBeNull();

    // delay 22 -> ready 08:59 -> slack=-9 -> best=-7 <= 0 -> MISSED
    const missedRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: 22, feedAgeMin: 1, now: "2026-12-17T08:17:00Z" })
    });
    const missedBody = (await missedRes.json()) as SimulateTripResponse;
    expect(missedBody.trip.assessment.state).toBe("MISSED");
    expect(missedBody.alertEmitted?.transitionType).toBe("ESCALATION_TO_MISSED");

    // delay 1 -> slack=+12 -> worst=+10 -> SAFE (recovery)
    const recoverRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: 1, feedAgeMin: 1, now: "2026-12-17T08:18:00Z" })
    });
    const recoverBody = (await recoverRes.json()) as SimulateTripResponse;
    expect(recoverBody.trip.assessment.state).toBe("SAFE");
    expect(recoverBody.alertEmitted?.transitionType).toBe("RECOVERY_TO_SAFE");

    // Persisted trip shows all 3 distinct alert events
    const tripRes = await fetch(`${server.baseUrl}/trips/${tripId}`);
    const tripBody = (await tripRes.json()) as TripResponse;
    expect(tripBody.alerts).toHaveLength(3);
  });

  it("executes MonitorHandler repeatedly without creating duplicate alerts", async () => {
    let clockTime = "2026-12-17T08:15:00Z";
    const container = createBackendContainer(() => new Date(clockTime));
    const clearPreset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;

    const created = await container.tripService.createTrip({
      journey: clearPreset.journey,
      scenarioId: clearPreset.id,
      alertEmail: "monitor@example.com",
      now: clockTime,
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });

    // Feed deteriorates in background while clock advances to stale age
    clockTime = "2026-12-17T08:25:00Z";
    container.feedProvider.setTripSimulation(created.trip.tripId, {
      delayMin: 12,
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });

    const firstRun: MonitorRunResult = await container.monitorHandler.run();
    expect(firstRun.evaluatedCount).toBe(1);
    expect(firstRun.transitionsDetected).toBe(1);
    expect(firstRun.alertsRecorded).toBe(1);
    expect(firstRun.dataSource.mode).toBe("DEMO_SIMULATED");

    // Running monitor repeatedly with unchanged state produces 0 new alerts
    const secondRun = await container.monitorHandler.run();
    const thirdRun = await container.monitorHandler.run();
    expect(secondRun.transitionsDetected).toBe(0);
    expect(secondRun.alertsRecorded).toBe(0);
    expect(thirdRun.alertsRecorded).toBe(0);

    const storedAlerts = await container.alertRepository.listByTripId(created.trip.tripId);
    expect(storedAlerts).toHaveLength(1);
  });

  it("re-evaluates stale data via injected clock without relying on wall clock or delay changes", async () => {
    let clockTime = "2026-12-17T08:15:00Z";
    const container = createBackendContainer(() => new Date(clockTime));
    const clearPreset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;

    // Clear Morning has arrival 08:30Z, delay 2m -> predicted 08:32Z, transferNeeded 7m -> ready 08:39Z,
    // dep2 08:50Z -> slackMin = 11m.
    // At 08:15Z with lastUpdateAt 08:14Z: dataAge = 1m -> uncertainty = 2m -> worstCase = +9m -> SAFE.
    const created = await container.tripService.createTrip({
      journey: clearPreset.journey,
      scenarioId: clearPreset.id,
      alertEmail: "stale-clock@example.com",
      now: clockTime,
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });
    expect(created.trip.assessment.state).toBe("SAFE");
    expect(created.trip.assessment.margins.dataAgeMin).toBe(1);

    // Advance injected clock by 30 minutes (delay stays 2m; only telemetry age grows to 31m)
    // uncertaintyMin = 2 + min(15, floor(31 / 3)) = 12m -> worstCase = 11 - 12 = -1m -> AT_RISK.
    clockTime = "2026-12-17T08:45:00Z";
    const monitorResult = await container.monitorHandler.run();

    expect(monitorResult.evaluatedCount).toBe(1);
    expect(monitorResult.transitionsDetected).toBe(1);
    expect(monitorResult.alertsRecorded).toBe(1);
    expect(monitorResult.evaluatedAt).toBe("2026-12-17T08:45:00.000Z");
    expect(monitorResult.dataSource.isStale).toBe(true);

    const updated = await container.tripService.getTrip(created.trip.tripId);
    expect(updated.trip.currentDelayMin).toBe(2);
    expect(updated.trip.assessment.state).toBe("AT_RISK");
    expect(updated.trip.assessment.margins.dataAgeMin).toBe(31);
    expect(updated.trip.assessment.margins.uncertaintyMin).toBe(12);
    expect(updated.trip.stateEpoch).toBe(1);
    expect(updated.alerts).toHaveLength(1);
  });

  it("increments stateEpoch across SAFE -> AT_RISK -> MISSED -> SAFE -> AT_RISK without mis-deduplicating the second AT_RISK", async () => {
    let clockTime = "2026-12-17T08:15:00Z";
    const container = createBackendContainer(() => new Date(clockTime));
    const clearPreset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;

    const created = await container.tripService.createTrip({
      journey: clearPreset.journey,
      scenarioId: clearPreset.id,
      alertEmail: "epoch@example.com",
      now: clockTime,
      lastUpdateAt: "2026-12-17T08:14:00Z"
    });
    const tripId = created.trip.tripId;
    expect(created.trip.stateEpoch).toBe(0);
    expect(created.trip.assessment.state).toBe("SAFE");

    // 1. SAFE -> AT_RISK (epoch 0 -> 1)
    clockTime = "2026-12-17T08:16:00Z";
    const step1 = await container.tripService.simulateTrip(tripId, { delayMin: 12, feedAgeMin: 1 });
    expect(step1.trip.assessment.state).toBe("AT_RISK");
    expect(step1.trip.stateEpoch).toBe(1);
    expect(step1.alertEmitted?.idempotencyKey).toBe(`trip:${tripId}:epoch:0:SAFE->AT_RISK`);

    // Unchanged state keeps epoch at 1 and emits no alert
    clockTime = "2026-12-17T08:16:30Z";
    const unchanged = await container.tripService.simulateTrip(tripId, { delayMin: 12, feedAgeMin: 1 });
    expect(unchanged.trip.stateEpoch).toBe(1);
    expect(unchanged.alertEmitted).toBeNull();

    // 2. AT_RISK -> MISSED (epoch 1 -> 2)
    clockTime = "2026-12-17T08:17:00Z";
    const step2 = await container.tripService.simulateTrip(tripId, { delayMin: 22, feedAgeMin: 1 });
    expect(step2.trip.assessment.state).toBe("MISSED");
    expect(step2.trip.stateEpoch).toBe(2);
    expect(step2.alertEmitted?.idempotencyKey).toBe(`trip:${tripId}:epoch:1:AT_RISK->MISSED`);

    // 3. MISSED -> SAFE (epoch 2 -> 3)
    clockTime = "2026-12-17T08:18:00Z";
    const step3 = await container.tripService.simulateTrip(tripId, { delayMin: 1, feedAgeMin: 1 });
    expect(step3.trip.assessment.state).toBe("SAFE");
    expect(step3.trip.stateEpoch).toBe(3);
    expect(step3.alertEmitted?.idempotencyKey).toBe(`trip:${tripId}:epoch:2:MISSED->SAFE`);

    // 4. SAFE -> AT_RISK again (epoch 3 -> 4): must create a new alert, not collide with epoch 0
    clockTime = "2026-12-17T08:19:00Z";
    const step4 = await container.tripService.simulateTrip(tripId, { delayMin: 12, feedAgeMin: 1 });
    expect(step4.trip.assessment.state).toBe("AT_RISK");
    expect(step4.trip.stateEpoch).toBe(4);
    expect(step4.deduplicated).toBe(false);
    expect(step4.alertEmitted).not.toBeNull();
    expect(step4.alertEmitted?.transitionType).toBe("ESCALATION_TO_AT_RISK");
    expect(step4.alertEmitted?.idempotencyKey).toBe(`trip:${tripId}:epoch:3:SAFE->AT_RISK`);

    const finalState = await container.tripService.getTrip(tripId);
    expect(finalState.alerts).toHaveLength(4);
    expect(finalState.alerts.map((a) => a.idempotencyKey)).toEqual([
      `trip:${tripId}:epoch:0:SAFE->AT_RISK`,
      `trip:${tripId}:epoch:1:AT_RISK->MISSED`,
      `trip:${tripId}:epoch:2:MISSED->SAFE`,
      `trip:${tripId}:epoch:3:SAFE->AT_RISK`
    ]);
  });

  it("aggregates monitor dataSource using the oldest lastUpdateAt and worst-case staleness", async () => {
    const clockTime = "2026-12-17T08:30:00Z";
    const container = createBackendContainer(() => new Date(clockTime));
    const clearPreset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;

    // Trip 1: stale telemetry (lastUpdateAt 20 minutes ago)
    await container.tripService.createTrip({
      journey: clearPreset.journey,
      scenarioId: clearPreset.id,
      now: clockTime,
      lastUpdateAt: "2026-12-17T08:10:00Z"
    });

    // Trip 2: fresh telemetry (lastUpdateAt 1 minute ago)
    await container.tripService.createTrip({
      journey: clearPreset.journey,
      scenarioId: clearPreset.id,
      now: clockTime,
      lastUpdateAt: "2026-12-17T08:29:00Z"
    });

    const result = await container.monitorHandler.run();
    expect(result.evaluatedCount).toBe(2);
    expect(result.dataSource.mode).toBe("DEMO_SIMULATED");
    expect(result.dataSource.lastUpdateAt).toBe("2026-12-17T08:10:00.000Z");
    expect(result.dataSource.dataAgeMin).toBe(20);
    expect(result.dataSource.isStale).toBe(true);
  });

  it("caches POST /monitor/run inside cooldown window and returns fresh result after it", async () => {
    let clockTime = "2026-12-17T08:15:00.000Z";
    const { dispatch, container } = createHttpDispatcher({
      clock: () => new Date(clockTime),
      env: { MONITOR_RUN_COOLDOWN_SECONDS: "10" }
    });

    const first = await dispatch({ method: "POST", path: "/monitor/run" });
    expect(first.statusCode).toBe(200);
    const firstBody = JSON.parse(first.body) as MonitorRunResult;
    expect(firstBody.evaluatedAt).toBe("2026-12-17T08:15:00.000Z");
    expect(firstBody.evaluatedCount).toBe(0);

    // Add a trip and advance clock by 5 seconds (still inside 10s cooldown).
    const clearPreset = SCENARIO_PRESETS.find((s) => s.id === "clear-morning")!;
    await container.tripService.createTrip({
      journey: clearPreset.journey,
      scenarioId: clearPreset.id,
      now: clockTime,
      lastUpdateAt: "2026-12-17T08:14:00.000Z"
    });
    clockTime = "2026-12-17T08:15:05.000Z";

    const cached = await dispatch({ method: "POST", path: "/monitor/run" });
    expect(cached.statusCode).toBe(200);
    const cachedBody = JSON.parse(cached.body) as MonitorRunResult;
    expect(cachedBody).toEqual(firstBody);

    // Advance past 10s cooldown window.
    clockTime = "2026-12-17T08:15:11.000Z";
    const fresh = await dispatch({ method: "POST", path: "/monitor/run" });
    expect(fresh.statusCode).toBe(200);
    const freshBody = JSON.parse(fresh.body) as MonitorRunResult;
    expect(freshBody.evaluatedAt).toBe("2026-12-17T08:15:11.000Z");
    expect(freshBody.evaluatedCount).toBe(1);
  });

  it("returns 404 NOT_FOUND for POST /monitor/run when ENABLE_PUBLIC_MONITOR_RUN is false", async () => {
    const { dispatch } = createHttpDispatcher({
      clock: () => new Date("2026-12-17T08:15:00.000Z"),
      env: { ENABLE_PUBLIC_MONITOR_RUN: "false" }
    });

    const res = await dispatch({ method: "POST", path: "/monitor/run" });
    expect(res.statusCode).toBe(404);
    expect(JSON.parse(res.body) as ApiErrorResponse).toMatchObject({
      error: { code: "NOT_FOUND" }
    });
  });
});
