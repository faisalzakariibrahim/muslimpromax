import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";
import { cancelPrayerNotifications } from "../notifications/prayerNotifications";
import { deleteVoiceClips } from "../notifications/voice";

/** Sign out, and stop alerts that carry this person's name and settings. */
export async function signOut() {
  await cancelPrayerNotifications().catch(() => {});
  await deleteVoiceClips().catch(() => {});
  const { error } = await supabase.auth.signOut();
  // Offline, or already signed out elsewhere: still sign this device out.
  if (error) await supabase.auth.signOut({ scope: "local" });
}

/**
 * Delete the account and everything saved with it, then clear this phone.
 * The server goes first: if that fails, nothing here is touched.
 */
export async function deleteAccount() {
  const { error } = await supabase.rpc("delete_my_account");
  if (error) throw new Error("Nothing was deleted. Check your connection and try again.");
  await cancelPrayerNotifications().catch(() => {});
  await deleteVoiceClips().catch(() => {});
  const keys = await AsyncStorage.getAllKeys().catch(() => []);
  await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith("mpm."))).catch(() => {});
  await supabase.auth.signOut({ scope: "local" });
}
