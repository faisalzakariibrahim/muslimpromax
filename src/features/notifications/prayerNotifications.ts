import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { setAlertChannels } from "../../../modules/alert-sounds";
import { whereAmI } from "../../lib/whereAmI";
import { prayerTimesFor } from "../../lib/prayerTimes";
import { oneAtATime } from "../../lib/oneAtATime";
import { MAX_ALERTS, planDays, PlannedNote, renewAt } from "./plan";
import { getNotificationPrefs, NotificationPrefs, setNotificationPrefs } from "./prefs";
import { isPaused } from "../prayer/prayerLog";
import { clipUri } from "./clipStore";
import { announcesItself } from "./usePrayerMoment";
import { profileName, voiceAlerts } from "./voice";
import { savePushAlerts, turnPushOff } from "./webPush";
import { getPrayerSettings, PrayerSettings, toConfig } from "../prayer/prayerSettings";
import { adhanAlertFor, RECITERS } from "../prayer/adhanAudio";
import { ALERT_FILE } from "./soundFiles";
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
  // Without a greeting (still being made, or an older Android), the adhan is closest to what they chose.
  if (prefs.alertSound === "voice") return voice?.[prayer] ?? adhanAlertFor(prayer, settings) ?? "default";
  if (prefs.alertSound === "adhan") return adhanAlertFor(prayer, settings) ?? "default";
  return "default";
}

const voiceChannelId = (file: string) => "voice_" + file.replace(/^mpm-voice-|\.wav$/g, "").replace(/-/g, "_");

/** Android: gives each greeting its own channel. Falls back to the adhan or chime where that isn't possible. */
async function withChannels(voice: Record<PrayerName, string>): Promise<Record<PrayerName, string> | null> {
  if (Platform.OS !== "android") return voice;
  const names = Object.keys(voice) as PrayerName[];
  const channels = await Promise.all(
    names.map(async (p) => ({ id: voiceChannelId(voice[p]), name: `${cap(p)} · your greeting`, file: (await clipUri(voice[p])) ?? "" }))
  );
  const ready = await setAlertChannels(channels);
  return channels.every((c) => ready.includes(c.id)) ? voice : null;
}

/** Android plays a channel's sound, not the notification's: one channel per sound. */
function androidChannel(sound: string): string {
  if (sound.startsWith("mpm-voice-")) return voiceChannelId(sound);
  if (sound.startsWith("adhan_")) return sound.replace(/\.wav$/, "");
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
    handleNotification: async (n) => {
      // The open app speaks on its prayer page; don't talk over it.
      const speaks = n.request.content.data?.kind === "adhan" && (await announcesItself().catch(() => false));
      return { shouldShowBanner: !speaks, shouldShowList: true, shouldPlaySound: !speaks, shouldSetBadge: false };
    },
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
// Scheduling: several days ahead, topped up on launch and on return to the app
// ---------------------------------------------------------------------------
/** The website: tell the server when to wake this browser. A month ahead, renewed on every visit. */
async function scheduleWeb(prefs: NotificationPrefs, cfg: ReturnType<typeof toConfig>): Promise<number> {
  const at = await whereAmI({ ask: false });
  if (!at && prefs.enabled && !prefs.paused) return 0;
  const plan = at && prefs.enabled && !prefs.paused ? planDays((d) => prayerTimesFor(at.lat, at.lng, d, cfg), new Date(), prefs.reminderMinutes, WEB_ALERTS) : [];
  lastSet = Date.now();
  return savePushAlerts(plan, (await profileName()) ?? "", prefs.reminderMinutes);
}
const WEB_ALERTS = 5 * MAX_ALERTS;

async function schedule(): Promise<number> {
  const prefs = await getNotificationPrefs();
  const settings = await getPrayerSettings();
  const cfg = toConfig(settings);
  if (Platform.OS === "web") return scheduleWeb(prefs, cfg);
  if (!prefs.enabled || prefs.paused) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return 0;
  }
  if (!(await ensurePermission())) return 0;

  const at = await whereAmI({ ask: false });
  if (!at) return 0;
  const { lat, lng } = at;
  const made = prefs.alertSound === "voice" ? await voiceAlerts(settings).catch(() => null) : null;
  const voice = made && (await withChannels(made).catch(() => null));
  const plan = planDays((day) => prayerTimesFor(lat, lng, day, cfg), new Date(), prefs.reminderMinutes);

  await Notifications.cancelAllScheduledNotificationsAsync();
  const when = (date: Date, sound: string) => ({
    type: Notifications.SchedulableTriggerInputTypes.DATE as const,
    date,
    ...(Platform.OS === "android" ? { channelId: androidChannel(sound) } : {}),
  });
  for (const note of plan) {
    const sound = note.kind === "reminder" ? "default" : startSound(prefs, settings, voice, note.name);
    await Notifications.scheduleNotificationAsync({
      content: content(note, prefs.reminderMinutes, sound),
      trigger: when(note.at, sound),
    });
  }
  const renew = renewAt(plan);
  if (renew) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Keep your prayer alerts coming",
        body: "Open MuslimProMax once to set the next days of prayer alerts.",
        sound: "default",
      },
      trigger: when(renew, "default"),
    });
  }
  lastSet = Date.now();
  return plan.length;
}

let lastSet = 0;
/** Set the coming days of alerts. Calls that arrive together never overlap. */
export const schedulePrayerNotifications = oneAtATime(schedule);

/** On return to the app: top up if it has been a while (an open app can sit for days). */
export async function refreshPrayerNotifications(): Promise<void> {
  if (Date.now() - lastSet > 3 * 3_600_000) await schedulePrayerNotifications();
}

/** Learn whether Period Pause is on, and silence or restore the alerts if that changed. */
export async function syncPause(): Promise<boolean> {
  const paused = await isPaused();
  if (paused !== !!(await getNotificationPrefs()).paused) {
    await setNotificationPrefs({ paused });
    schedulePrayerNotifications().catch(() => {});
  }
  return paused;
}

/** Stops every alert on this device, for signing out. */
export async function cancelPrayerNotifications() {
  if (Platform.OS === "web") return turnPushOff();
  await setAlertChannels([]);
  await Notifications.cancelAllScheduledNotificationsAsync();
}
