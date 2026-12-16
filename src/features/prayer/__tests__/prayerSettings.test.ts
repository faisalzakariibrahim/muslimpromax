jest.mock("@react-native-async-storage/async-storage", () => {
  let store: Record<string, string> = {};
  return {
    getItem: async (k: string) => store[k] ?? null,
    setItem: async (k: string, v: string) => void (store[k] = v),
    __reset: () => (store = {}),
  };
});
jest.mock("expo-audio", () => ({}), { virtual: true });

import {
  getPrayerSettings,
  setPrayerSettings,
  toConfig,
  effectiveMethod,
  DEFAULT_PRAYER_SETTINGS,
  __resetPrayerSettingsCache,
} from "../prayerSettings";
import { recommendedMethod } from "../../../lib/prayerTimes";

beforeEach(() => {
  require("@react-native-async-storage/async-storage").__reset();
  __resetPrayerSettingsCache();
});

describe("prayer settings", () => {
  it("defaults to automatic method, Standard Asr, adhan on for all prayers", async () => {
    const s = await getPrayerSettings();
    expect(s.method).toBe("auto");
    expect(s.madhab).toBe("auto");
    expect(Object.values(s.adhan).every(Boolean)).toBe(true);
    expect(s.fajrReciter).toBe("alafasy-fajr");
  });
  it("persists changes and merges nested maps", async () => {
    await setPrayerSettings({ adjustments: { ...DEFAULT_PRAYER_SETTINGS.adjustments, isha: 4 } });
    __resetPrayerSettingsCache();
    const s = await getPrayerSettings();
    expect(s.adjustments.isha).toBe(4);
    expect(s.adjustments.fajr).toBe(0);
  });
  it("resolves automatic method from the country", () => {
    expect(effectiveMethod({ ...DEFAULT_PRAYER_SETTINGS, country: "US" })).toBe("NorthAmerica");
    expect(effectiveMethod({ ...DEFAULT_PRAYER_SETTINGS, country: "SA" })).toBe("UmmAlQura");
    expect(effectiveMethod({ ...DEFAULT_PRAYER_SETTINGS, country: "PK" })).toBe("Karachi");
    expect(effectiveMethod({ ...DEFAULT_PRAYER_SETTINGS, country: null })).toBe("MuslimWorldLeague");
    expect(effectiveMethod({ ...DEFAULT_PRAYER_SETTINGS, method: "Egyptian", country: "US" })).toBe("Egyptian");
  });
  it("builds the calculation config", () => {
    const cfg = toConfig({ ...DEFAULT_PRAYER_SETTINGS, madhab: "hanafi", country: "GB" });
    expect(cfg.method).toBe(recommendedMethod("GB"));
    expect(cfg.madhab).toBe("hanafi");
    expect(cfg.highLatitude).toBe("auto");
  });
  it("follows the location automatically", () => {
    expect(toConfig({ ...DEFAULT_PRAYER_SETTINGS, country: "PK" })).toMatchObject({ method: "Karachi", madhab: "hanafi" });
    expect(toConfig({ ...DEFAULT_PRAYER_SETTINGS, country: "TR" })).toMatchObject({ method: "Turkey", madhab: "hanafi" });
    expect(toConfig({ ...DEFAULT_PRAYER_SETTINGS, country: "US" })).toMatchObject({ method: "NorthAmerica", madhab: "shafi" });
    expect(toConfig({ ...DEFAULT_PRAYER_SETTINGS, country: "SA" })).toMatchObject({ method: "UmmAlQura", madhab: "shafi" });
  });
});
