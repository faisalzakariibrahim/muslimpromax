/** Platform branching in the Salah Focus orchestrator, with the native module mocked. */
jest.mock("react-native", () => ({ Platform: { OS: "android" } }), { virtual: true });
jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: async () => ({ status: "granted" }),
  getLastKnownPositionAsync: async () => ({ coords: { latitude: 43.65, longitude: -79.38 } }),
  getCurrentPositionAsync: async () => ({ coords: { latitude: 43.65, longitude: -79.38 } }),
}));
jest.mock("@react-native-async-storage/async-storage", () => {
  let store: Record<string, string> = {};
  return {
    getItem: async (k: string) => store[k] ?? null,
    setItem: async (k: string, v: string) => void (store[k] = v),
    __reset: () => (store = {}),
  };
});
jest.mock("../../prayer/prayerSettings", () => ({
  getPrayerConfig: async () => ({ method: "NorthAmerica", madhab: "shafi", focusMinutes: 25, untilNextPrayer: false }),
}));

const native = {
  isSupported: jest.fn(() => true),
  authorizationStatus: jest.fn(() => "notDetermined"),
  requestAuthorization: jest.fn(async () => "notDetermined"),
  presentPicker: jest.fn(async () => ({ applications: 9, categories: 0, webDomains: 0 })),
  getSelectionSummary: jest.fn(() => ({ applications: 2, categories: 0, webDomains: 0 })),
  setHonorMode: jest.fn(),
  startSalahFocus: jest.fn((_windows: unknown[]) => 5),
  stopSalahFocus: jest.fn(),
  shieldNow: jest.fn(),
  clearShield: jest.fn(),
  readCounters: jest.fn(() => ({ bypass: 0, resist: 0, blockedSeconds: 0 })),
  consumePrayedPending: jest.fn(() => 0),
  listLaunchableApps: jest.fn(async () => [{ packageName: "com.instagram.android", label: "Instagram" }]),
  getBlockedPackages: jest.fn(() => ["com.instagram.android"]),
  setBlockedPackages: jest.fn(() => 1),
  getFocusState: jest.fn(() => ({ armed: false, brick: false, honor: true })),
};
jest.mock("../../../../modules/screen-time", () => ({ __esModule: true, default: native, ScreenTime: native }));

import {
  armForToday,
  chooseBlockedApps,
  enableFocus,
  ensureAuthorized,
  getBlockedApps,
  listPickableApps,
  saveBlockedApps,
  savedFocusState,
} from "../salahFocus";
import { acceptDisclosure, hasAcceptedDisclosure } from "../disclosure";

const RN = require("react-native") as { Platform: { OS: string } };

beforeEach(() => {
  jest.clearAllMocks();
  RN.Platform.OS = "android";
  require("@react-native-async-storage/async-storage").__reset();
  native.authorizationStatus.mockReturnValue("notDetermined");
  native.getFocusState.mockReturnValue({ armed: false, brick: false, honor: true });
});

describe("Android permission flow (Google Play disclosure)", () => {
  it("never opens Accessibility settings before the disclosure is accepted", async () => {
    expect(await ensureAuthorized()).toBe(false);
    expect(native.requestAuthorization).not.toHaveBeenCalled();
  });

  it("opens settings once the user agreed", async () => {
    await acceptDisclosure();
    expect(await hasAcceptedDisclosure()).toBe(true);
    await ensureAuthorized();
    expect(native.requestAuthorization).toHaveBeenCalledTimes(1);
  });

  it("is authorized without prompting when the service is on", async () => {
    native.authorizationStatus.mockReturnValue("approved");
    expect(await ensureAuthorized()).toBe(true);
    expect(native.requestAuthorization).not.toHaveBeenCalled();
  });
});

describe("Android arming", () => {
  beforeEach(() => native.authorizationStatus.mockReturnValue("approved"));

  it("launch-time re-arm does nothing unless the user armed it", async () => {
    expect(await armForToday()).toBe(0);
    expect(native.startSalahFocus).not.toHaveBeenCalled();
  });

  it("the user's Arm sends today's and tomorrow's windows with exact times", async () => {
    expect(await enableFocus()).toBe(5);
    const windows = native.startSalahFocus.mock.calls[0][0] as { name: string; startAt: number; endAt: number }[];
    expect(windows).toHaveLength(10);
    expect(windows.map((w) => w.name).slice(0, 5)).toEqual(["fajr", "dhuhr", "asr", "maghrib", "isha"]);
    for (const w of windows) expect(w.endAt - w.startAt).toBe(25 * 60_000);
    expect(windows[5].startAt).toBeGreaterThan(windows[0].startAt + 20 * 3600_000);
  });

  it("re-arms on launch once armed", async () => {
    native.getFocusState.mockReturnValue({ armed: true, brick: false, honor: true });
    expect(await armForToday()).toBe(5);
    expect(native.startSalahFocus).toHaveBeenCalledTimes(1);
  });

  it("won't arm without the service", async () => {
    native.authorizationStatus.mockReturnValue("notDetermined");
    expect(await enableFocus()).toBe(0);
  });
});

describe("Android selection", () => {
  it("lists apps and saves a cleaned selection", async () => {
    expect(await listPickableApps()).toHaveLength(1);
    expect(native.listLaunchableApps).toHaveBeenCalledWith(true);
    expect(getBlockedApps()).toEqual(["com.instagram.android"]);
    const sum = saveBlockedApps(["com.b", "com.a", "com.a", "com.android.settings"]);
    expect(native.setBlockedPackages).toHaveBeenCalledWith(["com.a", "com.b"]);
    expect(sum.applications).toBe(2);
  });

  it("doesn't open Apple's picker", async () => {
    await chooseBlockedApps();
    expect(native.presentPicker).not.toHaveBeenCalled();
  });

  it("reads the saved state", () => {
    native.getFocusState.mockReturnValue({ armed: true, brick: true, honor: false });
    expect(savedFocusState()).toEqual({ armed: true, brick: true, mode: "proof" });
  });
});

describe("iOS keeps its behaviour", () => {
  beforeEach(() => {
    RN.Platform.OS = "ios";
  });

  it("asks Apple directly, with no Android disclosure", async () => {
    native.requestAuthorization.mockImplementationOnce(async () => {
      native.authorizationStatus.mockReturnValue("approved");
      return "approved";
    });
    expect(await ensureAuthorized()).toBe(true);
  });

  it("arms with hour/minute windows only, on every call", async () => {
    native.authorizationStatus.mockReturnValue("approved");
    expect(await armForToday()).toBe(5);
    const windows = native.startSalahFocus.mock.calls[0][0] as Record<string, unknown>[];
    expect(windows).toHaveLength(5);
    expect(windows[0].startAt).toBeUndefined();
    expect(typeof windows[0].startHour).toBe("number");
  });

  it("uses Apple's picker and no Android selection calls", async () => {
    expect((await chooseBlockedApps()).applications).toBe(9);
    expect(await listPickableApps()).toEqual([]);
    expect(getBlockedApps()).toEqual([]);
    saveBlockedApps(["com.a"]);
    expect(native.setBlockedPackages).not.toHaveBeenCalled();
    expect(savedFocusState()).toBeNull();
  });
});
