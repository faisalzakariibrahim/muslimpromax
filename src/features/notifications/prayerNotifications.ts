import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Location from "expo-location";
import {
  prayerTimesFor,
  PrayerConfig,
} from "../../lib/prayerTimes";
import { planDay, PlannedNote } from "./plan";
import { getNotificationPrefs, NotificationPrefs } from "./prefs";
import { voiceSounds } from "./voice";
import { getPrayerSettings, PrayerSettings, toConfig } from "../prayer/prayerSettings";
import { adhanAlertFor, ALERT_FILE, RECITERS } from "../prayer/adhanAudio";
import type { PrayerName } from "../../lib/prayerTimes";

export const PRAYER_CATEGORY = "prayer";
export { planDay } from "./plan";
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Sound for a prayer's start alert, per the user's Alert sound setting. */
function startSound(
  prefs: NotificationPrefs,
  settings: PrayerSettings,
  voice: Record<PrayerName, string> | null,
  prayer: PrayerName
): string {
  if (prefs.alertSound === "voice") return voice?.[prayer] ?? "default";
  if (prefs.alertSound === "adhan") return adhanAlertFor(prayer, settings) ?? "default";
  return "default";
}

/** Android plays a channel's sound, not the notification's: one channel per sound. */
function androidChannel(sound: string): string {
  if (sound.startsWith("adhan-")) return sound.replace(/\.wav$/, "");
  return "prayer";
}

function content(n: PlannedNote, reminderMinutes: number, sound = "default"): Notifications.NotificationContentInput {
  const name = cap(n.name);
  if (n.kind === "reminder") {
    return {
      title: `${name} soon`,
      body: `${name} is in ${reminderMinutes} minutes. Wrap up and get ready.`,
      categoryIdentifier: PRAYER_CATEGORY,
      data: { prayer: n.name, kind: n.kind },
      interruptionLevel: "active",
      sound: "default",
    };
  }
  return {
    title: `${name} · time to pray`,
    body: "Pause and pray. Tap to verify when you're done.",
    categoryIdentifier: PRAYER_CATEGORY,
    data: { prayer: n.name, kind: n.kind },
    interruptionLevel: "timeSensitive", // breaks through Focus / silent
    sound,
  };
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function registerPrayerCategory() {
  await Notifications.setNotificationCategoryAsync(PRAYER_CATEGORY, [
    { identifier: "verify", buttonTitle: "Verify now", options: { opensAppToForeground: true } },
    { identifier: "prayed", buttonTitle: "I prayed", options: { opensAppToForeground: false } },
  ]);
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("prayer", {
      name: "Prayer times",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 250, 250, 250],
    });
    for (const r of RECITERS) {
      await Notifications.setNotificationChannelAsync(ALERT_FILE[r.id].replace(/\.wav$/, ""), {
        name: `Adhan · ${r.name}`,
        importance: Notifications.AndroidImportance.MAX,
        sound: ALERT_FILE[r.id],
        vibrationPattern: [0, 400, 200, 400],
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }
  }
}

export async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const req = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return req.granted;
}

// ---------------------------------------------------------------------------
// Scheduling — re-run daily (prayer times drift) on launch/foreground
// ---------------------------------------------------------------------------
export async function schedulePrayerNotifications(
  cfgIn?: PrayerConfig,
  horizonDays = 2
): Promise<number> {
  const prefs = await getNotificationPrefs();
  const settings = await getPrayerSettings();
  const cfg = cfgIn ?? toConfig(settings);
  if (!prefs.enabled) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return 0;
  }
  if (!(await ensurePermission())) return 0;

  const { status } = await Location.getForegroundPermissionsAsync();
  if (status !== "granted") return 0;
  const pos =
    (await Location.getLastKnownPositionAsync()) ??
    (await Location.getCurrentPositionAsync({}));
  const { latitude: lat, longitude: lng } = pos.coords;

  await Notifications.cancelAllScheduledNotificationsAsync();
  const voice = prefs.alertSound === "voice" ? await voiceSounds().catch(() => null) : null;

  const now = new Date();
  let scheduled = 0;
  for (let d = 0; d < horizonDays; d++) {
    const day = new Date(now);
    day.setDate(day.getDate() + d);
    const times = prayerTimesFor(lat, lng, day, cfg);
    // For future days nothing is in the past, so use epoch 0 as the floor.
    const plan = planDay(times, d === 0 ? now : new Date(0), prefs.reminderMinutes);
    for (const note of plan) {
      const sound = note.kind === "reminder" ? "default" : startSound(prefs, settings, voice, note.name);
      await Notifications.scheduleNotificationAsync({
        content: content(note, prefs.reminderMinutes, sound),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: note.at,
          ...(Platform.OS === "android" ? { channelId: androidChannel(sound) } : {}),
        },
      });
      scheduled++;
    }
  }
  return scheduled;
}

export async function cancelPrayerNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
