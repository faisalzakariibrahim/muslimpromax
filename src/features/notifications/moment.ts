import { PRAYERS, PrayerName } from "../../lib/prayerTimes";
import type { AlertSound } from "./prefs";

/** An app that slept through the start of a prayer stays quiet unless it is still this fresh. */
const FRESH_MS = 2 * 60_000;

/** The prayer that began between two looks at the clock, if any. */
export function startedSince(times: Record<PrayerName, Date>, last: Date, now: Date): PrayerName | null {
  return PRAYERS.find((p) => times[p] > last && times[p] <= now && now.getTime() - times[p].getTime() <= FRESH_MS) ?? null;
}

/** Screens where a sudden adhan would get in the way. */
const BUSY = new Set(["verify", "auth", "auth-callback", "onboarding", "join", "prayer-time", "delete-account"]);

/** Whether the open app itself announces the prayer, on its full-screen prayer page. */
export function opensMoment(s: { enabled: boolean; paused?: boolean; alertSound: AlertSound; section?: string; signedIn: boolean }): boolean {
  return s.signedIn && s.enabled && !s.paused && s.alertSound !== "chime" && !BUSY.has(s.section ?? "");
}
