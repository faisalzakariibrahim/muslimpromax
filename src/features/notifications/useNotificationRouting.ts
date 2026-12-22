import { useEffect } from "react";
import { getPrayerConfig } from "../prayer/prayerSettings";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Location from "expo-location";
import { router } from "expo-router";
import {
  prayerTimesFor,
  PrayerName,
} from "../../lib/prayerTimes";
import { logPrayer, recomputeStreak } from "../prayer/prayerLog";

/**
 * Routes taps on prayer notifications:
 *  - "I prayed" button  → log the prayer silently (no app open)
 *  - "Verify now" / tapping the banner → open the Proof Mode camera
 * Handles both a warm tap (listener) and a cold start (last response).
 */
const handled = new Set<string>();

export function useNotificationRouting() {
  useEffect(() => {
    // Notification actions don't exist in a browser.
    if (Platform.OS === "web") return;
    let mounted = true;
    const handle = (resp: Notifications.NotificationResponse) => {
      // Act on each tap once, and ignore stale ones replayed on a later launch.
      const id = resp.notification.request.identifier + resp.actionIdentifier;
      if (handled.has(id) || Date.now() - resp.notification.date > 2 * 3600_000) return;
      handled.add(id);
      const data = resp.notification.request.content.data as { prayer?: PrayerName; kind?: string };
      const action = resp.actionIdentifier;
      if (action === "prayed" && data.prayer) {
        creditPrayer(data.prayer).catch(() => {});
        return;
      }
      // let the router mount on cold start
      if (action === "verify") return void setTimeout(() => router.push("/verify"), 300);
      // Tapping a prayer-time alert opens the full-screen prayer page with the adhan.
      if (data.kind === "adhan" && data.prayer)
        return void setTimeout(() => router.push({ pathname: "/prayer-time", params: { prayer: data.prayer! } }), 300);
    };

    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    Notifications.getLastNotificationResponseAsync().then((r) => {
      if (mounted && r) handle(r);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
}

export async function creditPrayer(name: PrayerName) {
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status !== "granted") return;
  const pos =
    (await Location.getLastKnownPositionAsync()) ??
    (await Location.getCurrentPositionAsync({}));
  const times = prayerTimesFor(pos.coords.latitude, pos.coords.longitude, new Date(), await getPrayerConfig());
  const onTime = Date.now() - times[name].getTime() < 30 * 60_000;
  await logPrayer({
    name,
    scheduledAt: times[name],
    status: onTime ? "on_time" : "late",
    method: "honor",
    verified: false,
  });
  await recomputeStreak();
}
