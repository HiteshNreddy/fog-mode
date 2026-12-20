import type { TimetableService } from "@fog-mode/shared";

export const DEMO_TIMETABLE_LABEL =
  "DEMO_SIMULATED — Fictional Winter Rail Timetable Fixture";

/**
 * Reference `leg2.scheduledTime` anchors for demo journeys whose connecting
 * service ID does not appear verbatim in `DEMO_TIMETABLE` (e.g. Indian corridor
 * demo FM-165 -> FM-268 generated relative to wall-clock time).
 */
export const DEMO_LEG2_TIMETABLE_ANCHORS: Readonly<Record<string, string>> = {
  "FM-268": "2026-12-17T06:51:00+05:30"
};

/**
 * Pure helper that shifts all timetable departure/arrival timestamps by a
 * fixed millisecond offset without mutating the source array.
 */
export function shiftTimetableByOffset(
  timetable: readonly TimetableService[],
  offsetMs: number
): readonly TimetableService[] {
  if (offsetMs === 0) {
    return timetable;
  }
  return timetable.map((service) => ({
    ...service,
    scheduledDeparture: new Date(Date.parse(service.scheduledDeparture) + offsetMs).toISOString(),
    scheduledArrival: new Date(Date.parse(service.scheduledArrival) + offsetMs).toISOString()
  }));
}

/**
 * Pure helper that shifts all timetable departure/arrival timestamps by a
 * constant offset (`targetNowIso - referenceNowIso`) so demo fixtures can be
 * aligned to the current clock without mutating `DEMO_TIMETABLE`.
 */
export function rebaseTimetableToNow(
  timetable: readonly TimetableService[],
  referenceNowIso: string,
  targetNowIso: string
): readonly TimetableService[] {
  const refMs = Date.parse(referenceNowIso);
  const targetMs = Date.parse(targetNowIso);
  if (!Number.isFinite(refMs) || !Number.isFinite(targetMs)) {
    throw new Error("rebaseTimetableToNow requires valid ISO timestamps.");
  }
  return shiftTimetableByOffset(timetable, targetMs - refMs);
}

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
  },
  // --- Mysuru Junction -> Ernakulam Jn (MYS -> ERS) ---
  {
    serviceId: "16347-ERS",
    lineName: "Mangaluru–Thiruvananthapuram Express (Demo)",
    origin: "Mysuru Junction",
    destination: "Ernakulam Jn",
    scheduledDeparture: "2026-12-18T19:30:00+05:30",
    scheduledArrival: "2026-12-19T05:15:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "12677-ERS",
    lineName: "SBC–Ernakulam Intercity (Demo)",
    origin: "Mysuru Junction",
    destination: "Ernakulam Jn",
    scheduledDeparture: "2026-12-18T23:45:00+05:30",
    scheduledArrival: "2026-12-19T09:10:00+05:30",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16347-ERS-D2",
    lineName: "Mangaluru–Thiruvananthapuram Express (Demo)",
    origin: "Mysuru Junction",
    destination: "Ernakulam Jn",
    scheduledDeparture: "2026-12-19T19:30:00+05:30",
    scheduledArrival: "2026-12-20T05:15:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },

  // --- KSR Bengaluru -> Mysuru Junction (SBC -> MYS) ---
  {
    serviceId: "16535-MYS",
    lineName: "Gol Gumbaz Express (Demo)",
    origin: "KSR Bengaluru",
    destination: "Mysuru Junction",
    scheduledDeparture: "2026-12-18T15:50:00+05:30",
    scheduledArrival: "2026-12-18T18:45:00+05:30",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16216-MYS",
    lineName: "Chamundi Express (Demo)",
    origin: "KSR Bengaluru",
    destination: "Mysuru Junction",
    scheduledDeparture: "2026-12-18T18:15:00+05:30",
    scheduledArrival: "2026-12-18T21:05:00+05:30",
    platform: "4",
    dataMode: "DEMO_SIMULATED"
  },

  // --- KSR Bengaluru -> Ernakulam Jn (SBC -> ERS) ---
  {
    serviceId: "12677-SBC-ERS",
    lineName: "SBC–Ernakulam Intercity Express",
    origin: "KSR Bengaluru",
    destination: "Ernakulam Jn",
    scheduledDeparture: "2026-12-18T06:10:00+05:30",
    scheduledArrival: "2026-12-18T16:55:00+05:30",
    platform: "1",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16526-SBC-ERS",
    lineName: "KSR Bengaluru–Kanyakumari Express",
    origin: "KSR Bengaluru",
    destination: "Ernakulam Jn",
    scheduledDeparture: "2026-12-18T20:10:00+05:30",
    scheduledArrival: "2026-12-19T07:15:00+05:30",
    platform: "3",
    dataMode: "DEMO_SIMULATED"
  },

  // --- Hassan Junction -> Mangaluru Junction (HAS -> MAJN) ---
  {
    serviceId: "16585-HAS",
    lineName: "SMVB–Murdeshwar Express (Demo)",
    origin: "Hassan Junction",
    destination: "Mangaluru Junction",
    scheduledDeparture: "2026-12-18T19:40:00+05:30",
    scheduledArrival: "2026-12-19T00:25:00+05:30",
    platform: "1",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "07377-HAS",
    lineName: "Vijayapura–Mangaluru Special (Demo)",
    origin: "Hassan Junction",
    destination: "Mangaluru Junction",
    scheduledDeparture: "2026-12-18T23:15:00+05:30",
    scheduledArrival: "2026-12-19T04:00:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  },

  // --- Mangaluru Central -> Ernakulam Jn (MAQ -> ERS) ---
  {
    serviceId: "16603-MAQ-ERS",
    lineName: "Maveli Express (Demo)",
    origin: "Mangaluru Central",
    destination: "Ernakulam Jn",
    scheduledDeparture: "2026-12-18T17:30:00+05:30",
    scheduledArrival: "2026-12-19T02:10:00+05:30",
    platform: "1",
    dataMode: "DEMO_SIMULATED"
  },
  {
    serviceId: "16649-MAQ-ERS",
    lineName: "Parasuram Express (Demo)",
    origin: "Mangaluru Central",
    destination: "Ernakulam Jn",
    scheduledDeparture: "2026-12-19T05:05:00+05:30",
    scheduledArrival: "2026-12-19T14:15:00+05:30",
    platform: "2",
    dataMode: "DEMO_SIMULATED"
  }
];
