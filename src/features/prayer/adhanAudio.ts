/**
 * Adhan recordings: a 29.5 s alert version (bundled notification sound) and
 * the full adhan for the in-app prayer screen.
 *
 * Source: Internet Archive, "Adhan Notifications" (archive.org/details/
 * adhan.notifications), marked Public Domain by its uploader. The Archive does
 * not verify uploaders' licences, and these are recordings by well-known
 * reciters. CONFIRM RIGHTS WITH THE RECITERS OR REPLACE BEFORE APP STORE RELEASE.
 * See CREDITS.md.
 */
import { speak, stopSpeaking } from "../../lib/speaker";
import type { PrayerName } from "../../lib/prayerTimes";
import type { PrayerSettings, ReciterId } from "./prayerSettings";
import { ALERT_FILE } from "../notifications/soundFiles";

export type Reciter = { id: ReciterId; name: string; note: string; fajrOnly?: boolean };

export const RECITERS: Reciter[] = [
  { id: "qatami", name: "Nasser al-Qatami", note: "Calm, 2:12" },
  { id: "imadi", name: "Ahmed al-Imadi", note: "Classic, 2:59" },
  { id: "alafasy-fajr", name: "Mishary Alafasy", note: "Fajr adhan, 3:07", fajrOnly: true },
];

const FULL: Record<ReciterId, number> = {
  qatami: require("../../../assets/adhan/qatami.m4a"),
  imadi: require("../../../assets/adhan/imadi.m4a"),
  "alafasy-fajr": require("../../../assets/adhan/alafasy-fajr.m4a"),
};

export function reciterFor(prayer: PrayerName, s: PrayerSettings): ReciterId {
  return prayer === "fajr" ? s.fajrReciter : s.reciter;
}

/** Notification sound for a prayer when Alert sound = Adhan; null if adhan is off for it. */
export function adhanAlertFor(prayer: PrayerName, s: PrayerSettings): string | null {
  return s.adhan[prayer] ? ALERT_FILE[reciterFor(prayer, s)] : null;
}

/** The full adhan for a prayer. */
export const fullAdhan = (id: ReciterId): number => FULL[id];

/** Play a full adhan. Respects the silent switch (adhan is not an alarm). */
export async function playAdhan(id: ReciterId, onEnd?: () => void): Promise<void> {
  if (await speak([FULL[id]])) onEnd?.();
}

export const stopAdhan = stopSpeaking;
