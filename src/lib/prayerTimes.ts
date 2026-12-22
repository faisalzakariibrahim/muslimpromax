import {
  CalculationMethod,
  Coordinates,
  PrayerTimes,
  Qibla,
  Madhab,
  CalculationParameters,
  HighLatitudeRule,
  PolarCircleResolution,
} from "adhan";

/**
 * Local copy of the native module's SalahWindow shape. Kept here (rather than
 * imported from modules/screen-time) so this file depends only on `adhan` and
 * stays unit-testable without pulling in the React Native / Expo runtime.
 * The native module re-declares the identical type.
 */
export type SalahWindow = {
  name: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
};

export type PrayerName = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";
export const PRAYERS: PrayerName[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export type MethodKey =
  | "MuslimWorldLeague"
  | "NorthAmerica"
  | "Egyptian"
  | "UmmAlQura"
  | "Dubai"
  | "Qatar"
  | "Kuwait"
  | "MoonsightingCommittee"
  | "Singapore"
  | "Turkey"
  | "Tehran"
  | "Karachi";

export type PrayerConfig = {
  method: MethodKey;
  madhab: "shafi" | "hanafi";
  /**
   * "auto": pick the high-latitude rule for the location (seventh of the night
   * above 48°, where Fajr/Isha twilight can disappear in summer) and resolve
   * polar days from the nearest workable latitude. Omitted: library defaults.
   */
  highLatitude?: "auto";
  /** Manual per-prayer offsets in minutes (e.g. +2 for local mosque times). */
  adjustments?: Partial<Record<PrayerName, number>>;
  /** Minutes of blocking after each prayer time. Ignored if untilNextPrayer. */
  focusMinutes: number;
  /** Block until the next prayer begins instead of a fixed window. */
  untilNextPrayer: boolean;
};

export const DEFAULT_CONFIG: PrayerConfig = {
  method: "NorthAmerica",
  madhab: "shafi",
  focusMinutes: 25,
  untilNextPrayer: false,
};

function params(cfg: PrayerConfig, coords?: Coordinates): CalculationParameters {
  const p = (CalculationMethod[cfg.method] ?? CalculationMethod.NorthAmerica)();
  p.madhab = cfg.madhab === "hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  if (cfg.highLatitude === "auto" && coords) {
    p.highLatitudeRule = HighLatitudeRule.recommended(coords);
    p.polarCircleResolution = PolarCircleResolution.AqrabBalad;
  }
  for (const name of PRAYERS) {
    const m = cfg.adjustments?.[name];
    // Add to the method's own adjustments (some methods ship non-zero ones).
    if (m) p.adjustments[name] = (p.adjustments[name] ?? 0) + Math.max(-60, Math.min(60, Math.round(m)));
  }
  return p;
}

export function prayerTimesFor(
  lat: number,
  lng: number,
  date: Date,
  cfg: PrayerConfig
): Record<PrayerName, Date> {
  const coords = new Coordinates(lat, lng);
  const pt = new PrayerTimes(coords, date, params(cfg, coords));
  return { fajr: pt.fajr, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha };
}

/** Human-readable names for the settings picker. */
export const METHOD_LABEL: Record<MethodKey, string> = {
  MuslimWorldLeague: "Muslim World League",
  NorthAmerica: "ISNA (North America)",
  Egyptian: "Egyptian General Authority",
  UmmAlQura: "Umm Al-Qura (Makkah)",
  Karachi: "University of Karachi",
  Dubai: "Dubai",
  Qatar: "Qatar",
  Kuwait: "Kuwait",
  MoonsightingCommittee: "Moonsighting Committee",
  Singapore: "Singapore",
  Turkey: "Diyanet (Turkey)",
  Tehran: "Tehran",
};

/** A sensible default method for a country (ISO 3166 alpha-2). */
export function recommendedMethod(country?: string | null): MethodKey {
  const c = (country ?? "").toUpperCase();
  if (c === "US" || c === "CA") return "NorthAmerica";
  if (c === "SA" || c === "YE") return "UmmAlQura";
  if (["EG", "SD", "LY", "SY", "LB", "IQ", "JO", "PS", "MY"].includes(c)) return "Egyptian";
  if (["PK", "IN", "BD", "AF"].includes(c)) return "Karachi";
  if (c === "AE") return "Dubai";
  if (c === "QA") return "Qatar";
  if (c === "KW") return "Kuwait";
  if (c === "SG") return "Singapore";
  if (c === "TR") return "Turkey";
  if (c === "IR") return "Tehran";
  if (c === "GB" || c === "IE") return "MoonsightingCommittee";
  return "MuslimWorldLeague";
}

/**
 * The Asr school most followed in a country: Hanafi across South and Central
 * Asia, Turkey and the Balkans; Standard (Shafi'i/Maliki/Hanbali) elsewhere.
 */
const HANAFI_COUNTRIES = new Set([
  "PK", "IN", "BD", "AF", "TR", "AZ", "KZ", "UZ", "TJ", "TM", "KG", "BA", "AL", "XK", "MK",
]);
export function recommendedMadhab(country?: string | null): "shafi" | "hanafi" {
  return HANAFI_COUNTRIES.has((country ?? "").toUpperCase()) ? "hanafi" : "shafi";
}

export function qiblaDirection(lat: number, lng: number): number {
  return Qibla(new Coordinates(lat, lng));
}

/** Compute today's blocking windows as local hour/minute pairs for the native scheduler. */
export function computeSalahWindows(
  lat: number,
  lng: number,
  date: Date,
  cfg: PrayerConfig
): SalahWindow[] {
  const today = prayerTimesFor(lat, lng, date, cfg);
  // Tomorrow's fajr bounds the isha window when "until next prayer" is on.
  const tomorrow = new Date(date);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextFajr = prayerTimesFor(lat, lng, tomorrow, cfg).fajr;

  const order: { name: PrayerName; start: Date; next: Date }[] = [
    { name: "fajr", start: today.fajr, next: today.dhuhr },
    { name: "dhuhr", start: today.dhuhr, next: today.asr },
    { name: "asr", start: today.asr, next: today.maghrib },
    { name: "maghrib", start: today.maghrib, next: today.isha },
    { name: "isha", start: today.isha, next: nextFajr },
  ];

  return order.map(({ name, start, next }) => {
    const end = cfg.untilNextPrayer
      ? next
      : new Date(start.getTime() + cfg.focusMinutes * 60_000);
    return {
      name,
      startHour: start.getHours(),
      startMinute: start.getMinutes(),
      endHour: end.getHours(),
      endMinute: end.getMinutes(),
    };
  });
}

export function nextPrayer(
  times: Record<PrayerName, Date>,
  now = new Date()
): { name: PrayerName; at: Date } {
  for (const name of PRAYERS) {
    if (times[name] > now) return { name, at: times[name] };
  }
  return { name: "fajr", at: times.fajr }; // tomorrow
}

/** The most recent prayer whose time has already passed today (the active window). */
export function currentPrayer(
  times: Record<PrayerName, Date>,
  now = new Date()
): { name: PrayerName; at: Date } {
  let current: { name: PrayerName; at: Date } = { name: "isha", at: times.isha };
  for (const name of PRAYERS) {
    if (times[name] <= now) current = { name, at: times[name] };
  }
  // Before Fajr: the still-active window is last night's Isha.
  if (now < times.fajr) return { name: "isha", at: times.isha };
  return current;
}
