import AsyncStorage from "@react-native-async-storage/async-storage";

/** On-device app preferences (not synced). */
export type AppPrefs = {
  /** Show iftar / suhoor countdowns on Today. */
  ramadan: boolean;
};

const KEY = "mpm.appPrefs";
export const DEFAULT_APP_PREFS: AppPrefs = { ramadan: false };

export async function getAppPrefs(): Promise<AppPrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULT_APP_PREFS, ...JSON.parse(raw) } : DEFAULT_APP_PREFS;
  } catch {
    return DEFAULT_APP_PREFS;
  }
}

export async function setAppPrefs(p: Partial<AppPrefs>): Promise<AppPrefs> {
  const next = { ...(await getAppPrefs()), ...p };
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* non-fatal */
  }
  return next;
}
