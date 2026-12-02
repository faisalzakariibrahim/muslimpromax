/**
 * Visual skin for the hi-fi design (from the MuslimProMax Prototype).
 *
 * Pure data + math only — no React, no native modules — so it stays
 * unit-testable alongside prayerTimes.ts.
 */
import type { PrayerName } from "./prayerTimes";
import { PRAYERS } from "./prayerTimes";

export const PRAYER_LABEL: Record<PrayerName, string> = {
  fajr: "Fajr",
  dhuhr: "Dhuhr",
  asr: "Asr",
  maghrib: "Maghrib",
  isha: "Isha",
};

export const PRAYER_AR: Record<PrayerName, string> = {
  fajr: "صلاة الفجر",
  dhuhr: "صلاة الظهر",
  asr: "صلاة العصر",
  maghrib: "صلاة المغرب",
  isha: "صلاة العشاء",
};

export type GradientStop = { offset: number; color: string };

/** The Today sky follows the active prayer window. */
export const SKY: Record<PrayerName, GradientStop[]> = {
  fajr: [
    { offset: 0, color: "#141B3A" },
    { offset: 0.34, color: "#3B3566" },
    { offset: 0.66, color: "#C98A7A" },
    { offset: 1, color: "#0A1713" },
  ],
  dhuhr: [
    { offset: 0, color: "#1E5A63" },
    { offset: 0.38, color: "#2F7C74" },
    { offset: 0.6, color: "#4E9580" },
    { offset: 1, color: "#0A1713" },
  ],
  asr: [
    { offset: 0, color: "#24423F" },
    { offset: 0.38, color: "#6E7350" },
    { offset: 0.62, color: "#C29A5E" },
    { offset: 1, color: "#0A1713" },
  ],
  maghrib: [
    { offset: 0, color: "#1B2447" },
    { offset: 0.32, color: "#55395F" },
    { offset: 0.62, color: "#D2875E" },
    { offset: 1, color: "#0A1713" },
  ],
  isha: [
    { offset: 0, color: "#04080F" },
    { offset: 0.42, color: "#0C1A2C" },
    { offset: 0.72, color: "#0F2A24" },
    { offset: 1, color: "#0A1713" },
  ],
};

/** Welcome / onboarding sky (dawn into the app's green). */
export const WELCOME_SKY: GradientStop[] = [
  { offset: 0, color: "#141B3A" },
  { offset: 0.3, color: "#3B3566" },
  { offset: 0.56, color: "#B98174" },
  { offset: 0.78, color: "#2A3B2A" },
  { offset: 1, color: "#0A1713" },
];

/** Avatar "mark" colors a user can pick. */
export const MARKS = ["#E6C178", "#6BC79E", "#E2725B", "#8FB7E8", "#C9A0DC", "#F2F6F4"];

/* ---------------------------------------------------------------- day arc */

/** Arc drawn in a 350x104 viewBox: quadratic M20 90 Q175 -20 330 90. */
export const ARC_PATH = "M20 90 Q175 -20 330 90";

/** Where each prayer sits along the arc (0..1). */
const ARC_T: Record<PrayerName, number> = { fajr: 0.08, dhuhr: 0.35, asr: 0.55, maghrib: 0.78, isha: 0.92 };

/** Label y per prayer (tuned so labels clear the dots and baseline). */
const ARC_LABEL_Y: Record<PrayerName, number> = { fajr: 102, dhuhr: 60, asr: 56, maghrib: 73, isha: 102 };

export function arcPoint(t: number): { x: number; y: number } {
  const u = 1 - t;
  return { x: 20 + 310 * t, y: 90 * u * u - 40 * u * t + 90 * t * t };
}

export function arcDots(): { name: PrayerName; x: number; y: number; labelY: number }[] {
  return PRAYERS.map((name) => ({ name, ...arcPoint(ARC_T[name]), labelY: ARC_LABEL_Y[name] }));
}

/**
 * Sun position (0..1) along the arc for `now`, interpolated between the five
 * prayer times. Before Fajr it rises from the left edge; after Isha it settles
 * toward the right edge over five hours.
 */
export function sunT(times: Record<PrayerName, Date>, now = new Date()): number {
  const ms = now.getTime();
  const at = (p: PrayerName) => times[p].getTime();
  if (ms < at("fajr")) {
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const frac = (ms - dayStart.getTime()) / Math.max(1, at("fajr") - dayStart.getTime());
    return 0.02 + Math.max(0, Math.min(1, frac)) * 0.06;
  }
  if (ms >= at("isha")) {
    return ARC_T.isha + Math.min(1, (ms - at("isha")) / (300 * 60_000)) * 0.06;
  }
  for (let i = 0; i < PRAYERS.length - 1; i++) {
    const a = PRAYERS[i];
    const b = PRAYERS[i + 1];
    if (ms >= at(a) && ms < at(b)) {
      const f = (ms - at(a)) / (at(b) - at(a));
      return ARC_T[a] + (ARC_T[b] - ARC_T[a]) * f;
    }
  }
  return ARC_T.isha;
}

/* ------------------------------------------------------------- formatting */

const pad = (n: number) => String(n).padStart(2, "0");

/** h:mm:ss when an hour or more remains, else m:ss. */
export function countdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
}

export function clockTime(d: Date, withMeridiem = true): string {
  let h = d.getHours();
  const m = d.getMinutes();
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${pad(m)}${withMeridiem ? " " + ap : ""}`;
}

/** "Tuesday, Dec 1" */
export function dayLabel(d = new Date()): string {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
}

/**
 * Hijri date in Arabic (e.g. "٢٠ جمادى الآخرة ١٤٤٨"). Uses Intl's Islamic
 * calendar; returns "" where the JS engine lacks it rather than guessing.
 */
export function hijriLabel(d = new Date()): string {
  try {
    const s = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(d);
    // Drop the trailing era marker ("هـ") for a cleaner line.
    return s.replace(/\s*هـ\s*$/, "").trim();
  } catch {
    return "";
  }
}

/**
 * The prayer row status line, matching the prototype's states.
 */
export function rowState(opts: {
  status?: string;
  verified?: boolean;
  started: boolean;
  isNext: boolean;
  paused?: boolean;
}): { label: string; color: string } {
  const { status, verified, started, isNext, paused } = opts;
  if (status === "on_time" || status === "late") {
    if (verified) return { label: "Verified", color: "#E6C178" };
    return { label: status === "on_time" ? "On time" : "Late", color: "#6BC79E" };
  }
  if (paused) return { label: "Paused", color: "rgba(242,246,244,0.45)" };
  if (started) return { label: "Tap to log", color: "#F2F6F4" };
  if (isNext) return { label: "Up next", color: "rgba(242,246,244,0.45)" };
  return { label: "", color: "rgba(242,246,244,0.45)" };
}
