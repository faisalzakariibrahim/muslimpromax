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
import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from "expo-audio";
import type { PrayerName } from "../../lib/prayerTimes";
import type { PrayerSettings, ReciterId } from "./prayerSettings";

export type Reciter = { id: ReciterId; name: string; note: string; fajrOnly?: boolean };

export const RECITERS: Reciter[] = [
  { id: "qatami", name: "Nasser al-Qatami", note: "Calm, 2:12" },
  { id: "imadi", name: "Ahmed al-Imadi", note: "Classic, 2:59" },
  { id: "alafasy-fajr", name: "Mishary Alafasy", note: "Fajr adhan, 3:07", fajrOnly: true },
];

/** Bundled notification sound file names (see app.config.ts expo-notifications sounds). */
export const ALERT_FILE: Record<ReciterId, string> = {
  qatami: "adhan-qatami.wav",
  imadi: "adhan-imadi.wav",
  "alafasy-fajr": "adhan-alafasy-fajr.wav",
};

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

let player: AudioPlayer | null = null;

/** Play a full adhan. Respects the silent switch (adhan is not an alarm). */
export async function playAdhan(id: ReciterId, onEnd?: () => void): Promise<void> {
  await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "doNotMix" }).catch(() => {});
  stopAdhan();
  const p = createAudioPlayer(FULL[id]);
  player = p;
  const sub = p.addListener("playbackStatusUpdate", (st) => {
    if (st.didJustFinish) {
      sub.remove();
      if (player === p) player = null;
      p.remove();
      onEnd?.();
    }
  });
  p.play();
}

export function stopAdhan() {
  player?.pause();
  player?.remove();
  player = null;
}
