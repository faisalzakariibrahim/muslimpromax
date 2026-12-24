/**
 * Pure helpers for Salah Focus on Android: exact window times for the native
 * schedule, and the app selection. No React Native imports, so Jest runs them.
 */
import type { InstalledApp, SalahWindow } from "../../../modules/screen-time";
import { ALWAYS_EXEMPT } from "./blockRules";

const DAY_MS = 86_400_000;

/**
 * Adds epoch start/end to windows computed for `day` (local time). A window
 * whose end is not after its start crosses midnight (Isha "until Fajr").
 */
export function timeWindows(windows: SalahWindow[], day: Date): SalahWindow[] {
  return windows.map((w) => {
    const start = new Date(day);
    start.setHours(w.startHour, w.startMinute, 0, 0);
    const end = new Date(day);
    end.setHours(w.endHour, w.endMinute, 0, 0);
    let endAt = end.getTime();
    if (endAt <= start.getTime()) endAt += DAY_MS;
    return { ...w, startAt: start.getTime(), endAt };
  });
}

/**
 * Today's and tomorrow's windows, timed. Arming two days means blocking stays
 * exact through tomorrow even if the app isn't opened; after that the service
 * repeats the last times daily until the app re-arms.
 */
export function buildAndroidSchedule(today: SalahWindow[], tomorrow: SalahWindow[], now: Date): SalahWindow[] {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  return [...timeWindows(today, now), ...timeWindows(tomorrow, next)];
}

/** Windows still open or to come. */
export function upcoming(windows: SalahWindow[], now: number): SalahWindow[] {
  return windows.filter((w) => (w.endAt ?? 0) > now);
}

/** The selection as stored: trimmed, unique, sorted, never an exempt app or this app. */
export function normalizeSelection(packages: string[], ownPackage?: string): string[] {
  const out = new Set<string>();
  for (const raw of packages) {
    const p = raw.trim();
    if (!p || ALWAYS_EXEMPT.has(p) || p === ownPackage) continue;
    out.add(p);
  }
  return [...out].sort();
}

/** Flip one app in or out of the selection. */
export function toggleSelection(selected: string[], pkg: string): string[] {
  return selected.includes(pkg) ? selected.filter((p) => p !== pkg) : [...selected, pkg];
}

/** Picker search by name or package; chosen apps first, then A to Z. */
export function filterApps(apps: InstalledApp[], query: string, selected: ReadonlySet<string> = new Set()): InstalledApp[] {
  const q = query.trim().toLowerCase();
  const hits = q ? apps.filter((a) => a.label.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q)) : apps;
  return [...hits].sort((a, b) => {
    const s = Number(selected.has(b.packageName)) - Number(selected.has(a.packageName));
    return s || a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
  });
}

/** "3 apps", "1 app", "Nothing selected". */
export function selectionLabel(count: number): string {
  if (!count) return "Nothing selected";
  return `${count} ${count === 1 ? "app" : "apps"}`;
}
