/**
 * Prayer times vs. published reference timetables (AlAdhan API; fixtures from
 * scripts/fetch-reference-times.py), across methods, both Asr schools, a high
 * latitude in summer and eight time zones. Times are compared as wall-clock
 * time in each city's own zone, which also checks our time-zone handling.
 */
import ref from "./fixtures/aladhan-reference.json";
import { prayerTimesFor, PRAYERS, DEFAULT_CONFIG, MethodKey, PrayerName } from "../prayerTimes";

type Row = {
  city: string;
  lat: number;
  lng: number;
  tz: string;
  method: MethodKey;
  madhab: "shafi" | "hanafi";
  date: string; // DD-MM-YYYY
  times: Record<PrayerName, string>;
};

/** Allowed difference. Both sides round to the minute and use slightly different solar formulas. */
const TOLERANCE_MIN = 2;

/**
 * Documented method differences, in minutes (ours minus reference).
 * adhan-js's Dubai method adds a 3-minute precaution to Asr (as it does to
 * Dhuhr and Maghrib); AlAdhan's Dubai method omits it for Asr.
 */
const KNOWN_OFFSET: Partial<Record<MethodKey, Partial<Record<PrayerName, number>>>> = {
  Dubai: { asr: 3 },
};

const wall = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

describe.each(ref as Row[])("$city · $method · $madhab · $date", (row) => {
  const [dd, mm, yyyy] = row.date.split("-").map(Number);
  const ours = prayerTimesFor(row.lat, row.lng, new Date(yyyy, mm - 1, dd, 12), {
    ...DEFAULT_CONFIG,
    method: row.method,
    madhab: row.madhab,
  });
  it.each(PRAYERS)("%s within ±2 min", (p) => {
    const got = wall(ours[p], row.tz);
    const diff = Math.abs(minutes(got) - minutes(row.times[p]) - (KNOWN_OFFSET[row.method]?.[p] ?? 0));
    if (diff > TOLERANCE_MIN) throw new Error(`${p}: ours ${got}, reference ${row.times[p]} (${diff} min)`);
    expect(diff).toBeLessThanOrEqual(TOLERANCE_MIN);
  });
});

describe("manual adjustments", () => {
  it("shift only the adjusted prayer by the given minutes", () => {
    const base = prayerTimesFor(40.7128, -74.006, new Date(2026, 11, 16, 12), DEFAULT_CONFIG);
    const adj = prayerTimesFor(40.7128, -74.006, new Date(2026, 11, 16, 12), {
      ...DEFAULT_CONFIG,
      adjustments: { isha: 5, fajr: -3 },
    });
    expect((adj.isha.getTime() - base.isha.getTime()) / 60000).toBe(5);
    expect((adj.fajr.getTime() - base.fajr.getTime()) / 60000).toBe(-3);
    expect(adj.dhuhr.getTime()).toBe(base.dhuhr.getTime());
  });
  it("clamps extreme values to ±60 minutes", () => {
    const base = prayerTimesFor(40.7128, -74.006, new Date(2026, 11, 16, 12), DEFAULT_CONFIG);
    const adj = prayerTimesFor(40.7128, -74.006, new Date(2026, 11, 16, 12), { ...DEFAULT_CONFIG, adjustments: { asr: 500 } });
    expect((adj.asr.getTime() - base.asr.getTime()) / 60000).toBe(60);
  });
});
