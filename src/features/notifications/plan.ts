import { PRAYERS, PrayerName } from "../../lib/prayerTimes";

/**
 * Pure notification scheduling plan — no React Native / Expo imports, so it can
 * be unit tested. `prayerNotifications.ts` consumes this and does the I/O.
 */
export type PlannedNote = { name: PrayerName; kind: "reminder" | "adhan"; at: Date };

/**
 * Given a day's prayer times, return the notifications to schedule: an optional
 * "coming up" reminder `reminderMinutes` before each prayer, and the prayer-time
 * alert itself. Anything already in the past (relative to `now`) is dropped.
 */
export function planDay(
  times: Record<PrayerName, Date>,
  now: Date,
  reminderMinutes: number
): PlannedNote[] {
  const out: PlannedNote[] = [];
  for (const name of PRAYERS) {
    const at = times[name];
    if (reminderMinutes > 0) {
      const r = new Date(at.getTime() - reminderMinutes * 60_000);
      if (r.getTime() > now.getTime()) out.push({ name, kind: "reminder", at: r });
    }
    if (at.getTime() > now.getTime()) out.push({ name, kind: "adhan", at });
  }
  return out;
}

/** An iPhone keeps only the soonest 64 alerts per app; leave room for the reopen note. */
export const MAX_ALERTS = 60;

/** As many days of alerts as fit, soonest first, so they keep coming if the app stays closed. */
export function planDays(
  timesFor: (day: Date) => Record<PrayerName, Date>,
  now: Date,
  reminderMinutes: number,
  max = MAX_ALERTS
): PlannedNote[] {
  const out: PlannedNote[] = [];
  for (let d = 0; out.length < max && d < 30; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12);
    out.push(...planDay(timesFor(day), now, reminderMinutes));
  }
  out.length = Math.min(out.length, max);
  if (out[out.length - 1]?.kind === "reminder") out.pop();
  return out;
}

/** When to ask the person to open the app, so the next batch of alerts gets set. */
export function renewAt(plan: PlannedNote[]): Date | null {
  const last = plan[plan.length - 1];
  return last ? new Date(last.at.getTime() + 30 * 60_000) : null;
}
