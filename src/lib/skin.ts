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
  // Pre-dawn indigo warming to a rose horizon.
  fajr: [
    { offset: 0, color: "#0B1033" },
    { offset: 0.35, color: "#2E2A6B" },
    { offset: 0.62, color: "#B7748A" },
    { offset: 1, color: "#070B1C" },
  ],
  // Bright day: deep cobalt into sky blue.
  dhuhr: [
    { offset: 0, color: "#123A7A" },
    { offset: 0.4, color: "#2A63A8" },
    { offset: 0.64, color: "#4C86B8" },
    { offset: 1, color: "#070B1C" },
  ],
  // Afternoon: blue softening toward amber.
  asr: [
    { offset: 0, color: "#1A2E66" },
    { offset: 0.4, color: "#5A5E8E" },
    { offset: 0.64, color: "#C79A68" },
    { offset: 1, color: "#070B1C" },
  ],
  // Sunset: violet over a gold-coral horizon.
  maghrib: [
    { offset: 0, color: "#141A4A" },
    { offset: 0.34, color: "#4B2F6E" },
    { offset: 0.62, color: "#E08A5F" },
    { offset: 1, color: "#070B1C" },
  ],
  // Night: midnight blue, full stars.
  isha: [
    { offset: 0, color: "#03051A" },
    { offset: 0.45, color: "#0B1240" },
    { offset: 0.75, color: "#111A4C" },
    { offset: 1, color: "#070B1C" },
  ],
};

/** How many stars show in each window (0..1). */
export const STARS: Record<PrayerName, number> = { fajr: 0.6, dhuhr: 0.08, asr: 0.15, maghrib: 0.45, isha: 1 };

/** Welcome / onboarding sky (dawn into the app's green). */
export const WELCOME_SKY: GradientStop[] = [
  { offset: 0, color: "#141B3A" },
  { offset: 0.3, color: "#3B3566" },
  { offset: 0.56, color: "#B98174" },
  { offset: 0.78, color: "#1A1F4E" },
  { offset: 1, color: "#070B1C" },
];

/** Avatar "mark" colors a user can pick. */
export const MARKS = ["#F4CD7E", "#3DDC97", "#FF7A6B", "#8FB7E8", "#C9A0DC", "#F5F7FF"];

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

/**
 * Time left, with units so it can't be mistaken for a clock time:
 * "1h 02m" with an hour or more to go, "23m 05s" under an hour, "45s" in the last minute.
 */
export function countdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  if (h) return `${h}h ${pad(m)}m`;
  if (m) return `${m}m ${pad(x)}s`;
  return `${x}s`;
}

/** The same, as VoiceOver should say it: "1 hour 2 minutes". */
export function countdownSpoken(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (h) return [unit(h, "hour"), m ? unit(m, "minute") : ""].filter(Boolean).join(" ");
  if (m) return unit(m, "minute");
  return unit(x, "second");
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
    if (verified) return { label: "Verified", color: "#F4CD7E" };
    return { label: status === "on_time" ? "On time" : "Late", color: "#3DDC97" };
  }
  if (paused) return { label: "Paused", color: "rgba(245,247,255,0.45)" };
  if (started) return { label: "Tap to log", color: "#F5F7FF" };
  if (isNext) return { label: "Up next", color: "rgba(245,247,255,0.45)" };
  return { label: "", color: "rgba(245,247,255,0.45)" };
}
