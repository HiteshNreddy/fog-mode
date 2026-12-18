import { afterEach, describe, expect, it } from "vitest";
import type {
  ApiErrorResponse,
  CreateTripRequest,
  HealthResponse,
  MonitorRunResult,
  SimulateTripResponse,
  TripResponse,
  TripsListResponse
} from "@fog-mode/shared";
import { SCENARIO_PRESETS } from "../src/data/scenarios.js";
import { startLocalServer, type LocalServerInstance } from "../src/handlers/localServer.js";

const servers: LocalServerInstance[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) {
      await server.close();
    }
  }
});

describe("Stage D full-stack Indian corridor workflow", () => {
  it("runs custom Indian corridor creation -> AT_RISK -> MISSED (with tentative FM-272) -> monitor dedupe -> RECOVERY_TO_SAFE -> restart 404", async () => {
    let clockIso = "2026-12-17T06:25:00+05:30";
    const server = await startLocalServer({
      port: 0,
      corsOrigin: "http://localhost:5173",
      clock: () => new Date(clockIso)
    });
    servers.push(server);

    // 1. Health + DEMO_SIMULATED
    const healthRes = await fetch(`${server.baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as HealthResponse;
    expect(health.dataMode).toBe("DEMO_SIMULATED");

    // 2. Create custom Indian corridor trip (edited buffer 5 min, SAFE initially)
    const createPayload: CreateTripRequest = {
      alertEmail: "ops@fogmode.in",
      now: "2026-12-17T06:25:00+05:30",
      lastUpdateAt: "2026-12-17T06:24:00+05:30",
      journey: {
        userBufferMin: 5,
        leg1: {
          serviceId: "FM-165",
          lineName: "Kaveri Express",
          origin: "Bengaluru City",
          destination: "Mysuru Junction",
          scheduledTime: "2026-12-17T06:30:00+05:30",
          estimatedDelayMin: 0,
          platform: "2"
        },
        leg2: {
          serviceId: "FM-268",
          lineName: "Western Ghats Express",
          origin: "Mysuru Junction",
          destination: "Mangaluru Central",
          scheduledTime: "2026-12-17T06:51:00+05:30",
          estimatedDelayMin: 0,
          platform: "4"
        }
      }
    };
    const createRes = await fetch(`${server.baseUrl}/trips`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createPayload)
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as TripResponse;
    expect(created.trip.assessment.state).toBe("SAFE");
    expect(created.trip.journey.userBufferMin).toBe(5);

    const tripId = created.trip.tripId;

    // 3. List active trips
    const listRes = await fetch(`${server.baseUrl}/trips`);
    expect(listRes.status).toBe(200);
    const listed = (await listRes.json()) as TripsListResponse;
    expect(listed.trips.map((t) => t.tripId)).toContain(tripId);

    // 4. Simulate AT_RISK (delay 8 -> ready 06:38+13=06:51 -> slack 0, uncertainty 2 -> AT_RISK)
    const atRiskRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: 8, feedAgeMin: 1, now: "2026-12-17T06:25:00+05:30" })
    });
    expect(atRiskRes.status).toBe(200);
    const atRiskBody = (await atRiskRes.json()) as SimulateTripResponse;
    expect(atRiskBody.trip.assessment.state).toBe("AT_RISK");
    expect(atRiskBody.alertEmitted?.transitionType).toBe("ESCALATION_TO_AT_RISK");

    // 5. Simulate MISSED + stale data tentative fallback (delay 35 -> ready 07:13 for FM-272 (07:20) -> +7m slack; feedAge 30 -> uncertainty 12 -> tentative!)
    const missedRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: 35, feedAgeMin: 30, now: "2026-12-17T06:25:00+05:30" })
    });
    expect(missedRes.status).toBe(200);
    const missedBody = (await missedRes.json()) as SimulateTripResponse;
    expect(missedBody.trip.assessment.state).toBe("MISSED");
    expect(missedBody.alertEmitted?.transitionType).toBe("ESCALATION_TO_MISSED");
    expect(missedBody.trip.assessment.nextFeasibleService?.service.serviceId).toBe("FM-272");
    expect(missedBody.trip.assessment.nextFeasibleService?.slackMin).toBe(7);
    expect(missedBody.trip.assessment.nextFeasibleService?.isTentativeDueToStaleData).toBe(true);

    // 6. Run monitor at same timestamp -> no duplicate alerts recorded
    clockIso = "2026-12-17T06:25:00+05:30";
    const monRes = await fetch(`${server.baseUrl}/monitor/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    expect(monRes.status).toBe(200);
    const monBody = (await monRes.json()) as MonitorRunResult;
    expect(monBody.evaluatedCount).toBe(1);
    expect(monBody.alertsRecorded).toBe(0);

    // 7. Recover to SAFE (delay 0, fresh 1m -> ready 06:43 -> slack +8, worst +6 -> SAFE)
    const recoverRes = await fetch(`${server.baseUrl}/trips/${tripId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delayMin: 0, feedAgeMin: 1, now: "2026-12-17T06:25:00+05:30" })
    });
    expect(recoverRes.status).toBe(200);
    const recoverBody = (await recoverRes.json()) as SimulateTripResponse;
    expect(recoverBody.trip.assessment.state).toBe("SAFE");
    expect(recoverBody.alertEmitted?.transitionType).toBe("RECOVERY_TO_SAFE");

    // 8. Reload lookup preserves all 3 distinct alerts
    const reloadRes = await fetch(`${server.baseUrl}/trips/${tripId}`);
    expect(reloadRes.status).toBe(200);
    const reloaded = (await reloadRes.json()) as TripResponse;
    expect(reloaded.alerts.map((a) => a.transitionType)).toEqual([
      "ESCALATION_TO_AT_RISK",
      "ESCALATION_TO_MISSED",
      "RECOVERY_TO_SAFE"
    ]);

    // 9. Restart backend (fresh in-memory store) -> previous ID returns 404 TRIP_NOT_FOUND
    servers.pop();
    await server.close();
    const restarted = await startLocalServer({ port: 0, clock: () => new Date(clockIso) });
    servers.push(restarted);
    const staleRes = await fetch(`${restarted.baseUrl}/trips/${tripId}`);
    expect(staleRes.status).toBe(404);
    const staleErr = (await staleRes.json()) as ApiErrorResponse;
    expect(staleErr.error.code).toBe("TRIP_NOT_FOUND");
  });

  it("returns null fallback for No Backup Service preset via HTTP API", async () => {
    const noBackup = SCENARIO_PRESETS.find((s) => s.id === "no-backup-service")!;
    const server = await startLocalServer({
      port: 0,
      clock: () => new Date(noBackup.now)
    });
    servers.push(server);

    const createRes = await fetch(`${server.baseUrl}/trips`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        journey: noBackup.journey,
        scenarioId: noBackup.id,
        now: noBackup.now,
        lastUpdateAt: noBackup.lastUpdateAt
      })
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as TripResponse;
    expect(created.trip.assessment.state).toBe("MISSED");
    expect(created.trip.assessment.nextFeasibleService).toBeNull();
  });
});
