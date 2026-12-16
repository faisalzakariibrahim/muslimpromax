/**
 * AlAdhan (https://aladhan.com/prayer-times-api), a free prayer-times API, used
 * only as an optional reference and as a fallback when the on-device
 * calculation can't produce times. The app's own adhan-js calculation stays the
 * primary source and works offline.
 */
import { MethodKey, PrayerConfig, PrayerName, PRAYERS, prayerTimesFor } from "./prayerTimes";

/** AlAdhan method ids for our methods. */
export const ALADHAN_METHOD: Record<MethodKey, number> = {
  Karachi: 1,
  NorthAmerica: 2,
  MuslimWorldLeague: 3,
  UmmAlQura: 4,
  Egyptian: 5,
  Tehran: 7,
  Kuwait: 9,
  Qatar: 10,
  Singapore: 11,
  Turkey: 13,
  MoonsightingCommittee: 15,
  Dubai: 16,
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Turn AlAdhan "HH:MM" (or "HH:MM (EST)") strings into Dates on `date`'s day, device time zone. */
export function parseTimings(timings: Record<string, string>, date: Date): Record<PrayerName, Date> {
  const out = {} as Record<PrayerName, Date>;
  for (const p of PRAYERS) {
    const raw = timings[p[0].toUpperCase() + p.slice(1)];
    const m = /^(\d{1,2}):(\d{2})/.exec(raw ?? "");
    if (!m) throw new Error(`aladhan: missing ${p}`);
    out[p] = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(m[1]), Number(m[2]));
  }
  return out;
}

export async function fetchAladhanTimes(
  lat: number,
  lng: number,
  date: Date,
  cfg: PrayerConfig,
  timeoutMs = 8000
): Promise<Record<PrayerName, Date>> {
  const d = `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const url =
    `https://api.aladhan.com/v1/timings/${d}?latitude=${lat}&longitude=${lng}` +
    `&method=${ALADHAN_METHOD[cfg.method]}&school=${cfg.madhab === "hanafi" ? 1 : 0}` +
    `&latitudeAdjustmentMethod=1${tz ? `&timezonestring=${encodeURIComponent(tz)}` : ""}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`aladhan ${r.status}`);
    const body = await r.json();
    const times = parseTimings(body?.data?.timings ?? {}, date);
    // Apply the user's manual adjustments so both sources mean the same thing.
    for (const p of PRAYERS) {
      const m = cfg.adjustments?.[p];
      if (m) times[p] = new Date(times[p].getTime() + m * 60_000);
    }
    return times;
  } finally {
    clearTimeout(t);
  }
}

const valid = (t: Record<PrayerName, Date>) => PRAYERS.every((p) => t[p] instanceof Date && !isNaN(t[p].getTime()));

/**
 * On-device times, falling back to AlAdhan only if the local calculation
 * fails (e.g. extreme latitudes). Returns null when neither works.
 */
export async function prayerTimesWithFallback(
  lat: number,
  lng: number,
  date: Date,
  cfg: PrayerConfig
): Promise<{ times: Record<PrayerName, Date>; source: "device" | "aladhan" } | null> {
  try {
    const t = prayerTimesFor(lat, lng, date, cfg);
    if (valid(t)) return { times: t, source: "device" };
  } catch {}
  try {
    const t = await fetchAladhanTimes(lat, lng, date, cfg);
    if (valid(t)) return { times: t, source: "aladhan" };
  } catch {}
  return null;
}

/** Minutes each prayer differs between two timetables (a minus b). */
export function compareTimes(a: Record<PrayerName, Date>, b: Record<PrayerName, Date>): Record<PrayerName, number> {
  const out = {} as Record<PrayerName, number>;
  for (const p of PRAYERS) out[p] = Math.round((a[p].getTime() - b[p].getTime()) / 60_000);
  return out;
}
