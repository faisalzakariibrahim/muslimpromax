import { requireNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export type SelectionSummary = {
  applications: number;
  categories: number;
  webDomains: number;
};

export type SalahWindow = {
  name: string; // "fajr" | "dhuhr" | "asr" | "maghrib" | "isha"
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  /** Android only: exact start/end in epoch ms (iOS schedules by hour/minute). */
  startAt?: number;
  endAt?: number;
};

export type AuthorizationStatus = "approved" | "denied" | "notDetermined";

/** An app with a home-screen icon (Android picker). `icon` is a small PNG, base64. */
export type InstalledApp = {
  packageName: string;
  label: string;
  icon?: string;
};

export type FocusNativeState = { armed: boolean; brick: boolean; honor: boolean };

export type ScreenTimeNative = {
  isSupported(): boolean;
  authorizationStatus(): AuthorizationStatus;
  /** iOS: Apple's prompt. Android: opens Accessibility settings, resolves straight away. */
  requestAuthorization(): Promise<AuthorizationStatus>;
  presentPicker(): Promise<SelectionSummary>;
  getSelectionSummary(): SelectionSummary;
  setHonorMode(honor: boolean): void;
  startSalahFocus(windows: SalahWindow[]): number;
  stopSalahFocus(): void;
  shieldNow(): void;
  clearShield(): void;
  readCounters(): { bypass: number; resist: number; blockedSeconds: number };
  consumePrayedPending(): number; // unix seconds, 0 if none

  // Android only. On iOS Apple's picker keeps the selection private, so these
  // don't exist there; call them only when Platform.OS === "android".
  listLaunchableApps?(withIcons: boolean): Promise<InstalledApp[]>;
  getBlockedPackages?(): string[];
  setBlockedPackages?(packages: string[]): number;
  getFocusState?(): FocusNativeState;
};

// Expo Go, the Simulator and the web have no native module; they get this and
// report isSupported() === false so the UI can degrade gracefully.
export const noop: ScreenTimeNative = {
  isSupported: () => false,
  authorizationStatus: () => "notDetermined",
  requestAuthorization: async () => "notDetermined",
  presentPicker: async () => ({ applications: 0, categories: 0, webDomains: 0 }),
  getSelectionSummary: () => ({ applications: 0, categories: 0, webDomains: 0 }),
  setHonorMode: () => {},
  startSalahFocus: () => 0,
  stopSalahFocus: () => {},
  shieldNow: () => {},
  clearShield: () => {},
  readCounters: () => ({ bypass: 0, resist: 0, blockedSeconds: 0 }),
  consumePrayedPending: () => 0,
  listLaunchableApps: async () => [],
  getBlockedPackages: () => [],
  setBlockedPackages: () => 0,
  getFocusState: () => ({ armed: false, brick: false, honor: true }),
};

let native: ScreenTimeNative;
try {
  native = requireNativeModule<ScreenTimeNative>("ScreenTime");
} catch {
  native = noop;
}

// iOS: Apple Screen Time. Android: the accessibility-service blocker in
// modules/screen-time/android.
export const ScreenTime = Platform.OS === "ios" || Platform.OS === "android" ? native : noop;
export default ScreenTime;
