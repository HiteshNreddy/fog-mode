import type { TimetableService } from "@fog-mode/shared";

export const DEMO_TIMETABLE_LABEL =
  "DEMO_SIMULATED — Fictional Winter Rail Timetable Fixture";

/**
 * Fictional timetable fixture for Milestone 2/3 deterministic connection lookup.
 * Every service is explicitly tagged `dataMode: "DEMO_SIMULATED"`.
 */
export const DEMO_TIMETABLE: readonly TimetableService[] = [
  {
    serviceId: "FM-204",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T08:50:00Z",
    scheduledArrival: "2026-12-17T09:35:00Z",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-206",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T09:18:00Z",
    scheduledArrival: "2026-12-17T10:03:00Z",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-208",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T09:29:00Z",
    scheduledArrival: "2026-12-17T10:14:00Z",
    platform: "4",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-210",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T09:50:00Z",
    scheduledArrival: "2026-12-17T10:35:00Z",
    platform: "4",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-212",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T10:30:00Z",
    scheduledArrival: "2026-12-17T11:15:00Z",
    platform: "5",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-214",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T10:55:00Z",
    scheduledArrival: "2026-12-17T11:40:00Z",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-216",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T11:46:00Z",
    scheduledArrival: "2026-12-17T12:31:00Z",
    platform: "4",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-218",
    lineName: "Northpine Regional",
    origin: "Frostwick Junction",
    destination: "Northpine Terminal",
    scheduledDeparture: "2026-12-17T12:15:00Z",
    scheduledArrival: "2026-12-17T13:00:00Z",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-299",
    lineName: "Snowcap Last Shuttle",
    origin: "Frostwick Junction",
    destination: "Snowcap Ridge",
    scheduledDeparture: "2026-12-17T23:20:00Z",
    scheduledArrival: "2026-12-17T23:55:00Z",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  }
];
