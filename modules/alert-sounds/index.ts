import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export type AlertChannel = { id: string; name: string; file: string };

/** Missing in Expo Go, on iPhone and on the web. */
const native = Platform.OS === "android" ? requireOptionalNativeModule<{ setChannels(c: AlertChannel[]): Promise<string[]> }>("AlertSounds") : null;

/** Android: channels that play this phone's own recordings. Returns the ids that work. */
export async function setAlertChannels(channels: AlertChannel[]): Promise<string[]> {
  return (await native?.setChannels(channels).catch(() => [])) ?? [];
}
