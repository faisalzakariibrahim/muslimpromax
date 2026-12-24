/**
 * Android "Alarms & reminders": without it, Android may hold a prayer alert
 * back by several minutes to save battery.
 *
 * We declare SCHEDULE_EXACT_ALARM (the person allows it in system settings)
 * rather than USE_EXACT_ALARM, which Google Play keeps for alarm-clock and
 * calendar apps and checks by review. Android 14+ starts new installs with it
 * off, so the settings screen offers a one-tap way to turn it on.
 *
 * iPhone and the web have no such switch: always "allowed".
 */
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

/** Whether prayer alerts can ring on the exact minute. */
export async function exactAlarmsAllowed(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    // Expo Go or an older native build without the API: nothing to offer.
    return true;
  }
}

/** Opens Android's "Alarms & reminders" page for this app; resolves on return. */
export async function allowExactAlarms(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}
