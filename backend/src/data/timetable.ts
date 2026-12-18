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
  },
  {
    serviceId: "FM-272",
    lineName: "Western Ghats Express (Next Service)",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-17T07:20:00+05:30",
    scheduledArrival: "2026-12-17T13:45:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-274",
    lineName: "Karavali Winter Special",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-17T08:35:00+05:30",
    scheduledArrival: "2026-12-17T14:55:00+05:30",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-276",
    lineName: "Malabar Coastal Express",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-17T10:15:00+05:30",
    scheduledArrival: "2026-12-17T16:40:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16585",
    lineName: "SMVB–Murdeshwar Express",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-17T14:20:00+05:30",
    scheduledArrival: "2026-12-17T21:10:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "07377",
    lineName: "Vijayapura–Mangaluru Special",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-17T21:15:00+05:30",
    scheduledArrival: "2026-12-18T04:15:00+05:30",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-272-D2",
    lineName: "Western Ghats Express (Next Service)",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-18T07:20:00+05:30",
    scheduledArrival: "2026-12-18T13:45:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "FM-274-D2",
    lineName: "Karavali Winter Special",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-18T08:35:00+05:30",
    scheduledArrival: "2026-12-18T14:55:00+05:30",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16585-D2",
    lineName: "SMVB–Murdeshwar Express",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-18T14:20:00+05:30",
    scheduledArrival: "2026-12-18T21:10:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "07377-D2",
    lineName: "Vijayapura–Mangaluru Special",
    origin: "Mysuru Junction",
    destination: "Mangaluru Central",
    scheduledDeparture: "2026-12-18T21:15:00+05:30",
    scheduledArrival: "2026-12-19T04:15:00+05:30",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16515",
    lineName: "Karwar Express",
    origin: "Hassan Junction",
    destination: "Mangaluru Junction",
    scheduledDeparture: "2026-12-18T11:10:00+05:30",
    scheduledArrival: "2026-12-18T15:30:00+05:30",
    platform: "1",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16575",
    lineName: "Gomateshwara Express",
    origin: "Hassan Junction",
    destination: "Mangaluru Junction",
    scheduledDeparture: "2026-12-18T15:05:00+05:30",
    scheduledArrival: "2026-12-18T19:20:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16021-MYS",
    lineName: "Kaveri Express",
    origin: "KSR Bengaluru",
    destination: "Mysuru Junction",
    scheduledDeparture: "2026-12-18T06:45:00+05:30",
    scheduledArrival: "2026-12-18T09:30:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "20607-MYS",
    lineName: "Vande Bharat Express",
    origin: "KSR Bengaluru",
    destination: "Mysuru Junction",
    scheduledDeparture: "2026-12-18T10:25:00+05:30",
    scheduledArrival: "2026-12-18T12:15:00+05:30",
    platform: "1",
    dataMode: "DEMO_SIMULATED"
  }
];
