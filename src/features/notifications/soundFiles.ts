import type { ReciterId } from "../prayer/prayerSettings";

/**
 * Bundled adhan alert sounds, also listed in app.config.ts (expo-notifications).
 * Android allows only a-z, 0-9 and _ in these names; a hyphen stops the build.
 */
export const ALERT_FILE: Record<ReciterId, string> = {
  qatami: "adhan_qatami.wav",
  imadi: "adhan_imadi.wav",
  "alafasy-fajr": "adhan_alafasy_fajr.wav",
};
