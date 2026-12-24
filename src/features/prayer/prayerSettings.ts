/**
 * Prayer-time and adhan preferences, stored on the device (offline-first).
 * Every place that calculates times reads the config from here, so a change
 * in Settings applies to Today, Focus, Proof Mode and notifications alike.
 */
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_CONFIG, MethodKey, PrayerConfig, PrayerName, recommendedMadhab, recommendedMethod } from "../../lib/prayerTimes";

export type ReciterId = "qatami" | "imadi" | "alafasy-fajr";

export type PrayerSettings = {
  /** "auto" picks a method from the user's country. */
  method: MethodKey | "auto";
  /** "auto" follows the country's usual Asr school. */
  madhab: "auto" | "shafi" | "hanafi";
  /** Optional fine-tune on top of the automatic times, e.g. to match a local mosque. */
  adjustments: Record<PrayerName, number>;
  /** Play the adhan for this prayer (when Alert sound = Adhan). */
  adhan: Record<PrayerName, boolean>;
  reciter: Exclude<ReciterId, "alafasy-fajr">;
  fajrReciter: ReciterId;
  /** Last known country, for "auto" method. */
  country: string | null;
  /** Last known city, shown as "Automatic for Bayonne" before a fresh location arrives. */
  city: string | null;
};

const KEY = "mpm.prayerSettings";
const ALL = <T,>(v: T): Record<PrayerName, T> => ({ fajr: v, dhuhr: v, asr: v, maghrib: v, isha: v });

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  method: "auto",
  madhab: "auto",
  adjustments: ALL(0),
  adhan: ALL(true),
  reciter: "qatami",
  fajrReciter: "alafasy-fajr",
  country: null,
  city: null,
};

let cache: PrayerSettings | null = null;
const listeners = new Set<(s: PrayerSettings) => void>();

function merge(raw: Partial<PrayerSettings> | null): PrayerSettings {
  const d = DEFAULT_PRAYER_SETTINGS;
  return {
    ...d,
    ...(raw ?? {}),
    adjustments: { ...d.adjustments, ...(raw?.adjustments ?? {}) },
    adhan: { ...d.adhan, ...(raw?.adhan ?? {}) },
  };
}

export async function getPrayerSettings(): Promise<PrayerSettings> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cache = merge(raw ? JSON.parse(raw) : null);
  } catch {
    cache = merge(null);
  }
  return cache;
}

export async function setPrayerSettings(p: Partial<PrayerSettings>): Promise<PrayerSettings> {
  const next = merge({ ...(await getPrayerSettings()), ...p });
  cache = next;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* non-fatal; in-memory value still applies this session */
  }
  listeners.forEach((l) => l(next));
  return next;
}

/** The method actually used (resolves "auto"). */
export function effectiveMethod(s: PrayerSettings): MethodKey {
  return s.method === "auto" ? recommendedMethod(s.country) : s.method;
}

export function effectiveMadhab(s: PrayerSettings): "shafi" | "hanafi" {
  return s.madhab === "auto" ? recommendedMadhab(s.country) : s.madhab;
}

export function toConfig(s: PrayerSettings): PrayerConfig {
  return {
    ...DEFAULT_CONFIG,
    method: effectiveMethod(s),
    madhab: effectiveMadhab(s),
    highLatitude: "auto",
    adjustments: s.adjustments,
  };
}

/** The calculation config for every prayer-time computation in the app. */
export async function getPrayerConfig(): Promise<PrayerConfig> {
  return toConfig(await getPrayerSettings());
}

/** React hook: current settings, updated live when they change. */
export function usePrayerSettings(): PrayerSettings | null {
  const [s, setS] = useState<PrayerSettings | null>(cache);
  useEffect(() => {
    let alive = true;
    getPrayerSettings().then((v) => alive && setS(v));
    listeners.add(setS);
    return () => {
      alive = false;
      listeners.delete(setS);
    };
  }, []);
  return s;
}

/** For tests. */
export function __resetPrayerSettingsCache() {
  cache = null;
}
