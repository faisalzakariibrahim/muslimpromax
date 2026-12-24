/**
 * While the app is open, the prayer page opens by itself when a prayer begins
 * and speaks: the person's own greeting, then the adhan.
 */
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { router } from "expo-router";
import { prayerTimesFor } from "../../lib/prayerTimes";
import { unlockSpeaker } from "../../lib/speaker";
import { Fix, whereAmI } from "../../lib/whereAmI";
import { getPrayerConfig } from "../prayer/prayerSettings";
import { opensMoment, startedSince } from "./moment";
import { getNotificationPrefs } from "./prefs";

const LOOK_MS = 5_000;
const FIND_MS = 10 * 60_000;
const now = { section: undefined as string | undefined, signedIn: false };

/** Whether the open app will announce a prayer, so its notification needn't make a sound too. */
export async function announcesItself(): Promise<boolean> {
  return AppState.currentState === "active" && opensMoment({ ...(await getNotificationPrefs()), ...now });
}

export function usePrayerMoment(section: string | undefined, signedIn: boolean) {
  now.section = section;
  now.signedIn = signedIn;

  useEffect(unlockSpeaker, []);

  useEffect(() => {
    if (!signedIn) return;
    let last = new Date();
    let at: Fix | null = null;
    let found = 0;
    let busy = false;
    const look = async () => {
      if (busy) return;
      busy = true;
      try {
        if (!at || Date.now() - found > FIND_MS) {
          at = (await whereAmI({ ask: false })) ?? at;
          found = Date.now();
        }
        const t = new Date();
        const prayer = at && startedSince(prayerTimesFor(at.lat, at.lng, t, await getPrayerConfig()), last, t);
        last = t;
        // Phones freeze a hidden app; a hidden browser tab can still speak.
        if (prayer && (Platform.OS === "web" || AppState.currentState === "active") && opensMoment({ ...(await getNotificationPrefs()), ...now }))
          router.push({ pathname: "/prayer-time", params: { prayer } });
      } finally {
        busy = false;
      }
    };
    const run = () => void look().catch(() => {});
    run();
    const iv = setInterval(run, LOOK_MS);
    return () => clearInterval(iv);
  }, [signedIn]);
}
