import * as Location from "expo-location";
import { Platform } from "react-native";
import { getPrayerConfig } from "../prayer/prayerSettings";
import ScreenTime, { InstalledApp, SelectionSummary } from "../../../modules/screen-time";
import {
  computeSalahWindows,
  PrayerConfig,
} from "../../lib/prayerTimes";
import { buildAndroidSchedule, normalizeSelection } from "./androidSchedule";
import { hasAcceptedDisclosure } from "./disclosure";

/**
 * Salah Focus orchestrator.
 *
 * Prayer times shift a few minutes every day, but a DeviceActivitySchedule with
 * repeats:true is anchored to fixed hour/minute components. So we RE-ARM daily:
 * call `armForToday()` on launch, on foreground, and from a background refresh
 * task. That keeps the native windows aligned with the real prayer times.
 *
 * Android blocks with an accessibility service (modules/screen-time/android).
 * The same calls work there, with three differences: apps are picked from a
 * list drawn in JS (listPickableApps / saveBlockedApps), the user must
 * agree to the disclosure in disclosure.ts before Accessibility settings open,
 * and launch-time re-arming only happens if the user armed it themselves.
 */

export type FocusMode = "honor" | "proof";

const isAndroid = () => Platform.OS === "android";

export function isAuthorized(): boolean {
  return ScreenTime.isSupported() && ScreenTime.authorizationStatus() === "approved";
}

export async function ensureAuthorized(): Promise<boolean> {
  if (!ScreenTime.isSupported()) return false;
  if (ScreenTime.authorizationStatus() === "approved") return true;
  if (isAndroid()) {
    // Google Play: nobody goes to Accessibility settings before agreeing to the
    // in-app disclosure. The Focus screen shows it and calls this after "Agree".
    if (!(await hasAcceptedDisclosure())) return false;
    try {
      await ScreenTime.requestAuthorization();
    } catch {}
    // Usually still false: the user is in Settings now. The screen re-checks on return.
    return ScreenTime.authorizationStatus() === "approved";
  }
  try {
    await ScreenTime.requestAuthorization();
    return ScreenTime.authorizationStatus() === "approved";
  } catch {
    return false;
  }
}

export async function chooseBlockedApps(): Promise<SelectionSummary> {
  // Android has no system picker; the Focus screen shows AppPicker instead.
  if (isAndroid()) return ScreenTime.getSelectionSummary();
  return ScreenTime.presentPicker();
}

/** Android: apps with a home-screen icon that may be paused (never phone, messages, settings or this app). */
export async function listPickableApps(withIcons = true): Promise<InstalledApp[]> {
  if (!isAndroid() || !ScreenTime.listLaunchableApps) return [];
  return ScreenTime.listLaunchableApps(withIcons);
}

/** Android: the chosen package names, as saved on the phone. */
export function getBlockedApps(): string[] {
  if (!isAndroid() || !ScreenTime.getBlockedPackages) return [];
  return ScreenTime.getBlockedPackages();
}

/** Android: save the chosen apps. The service reads them even while the app is closed. */
export function saveBlockedApps(packages: string[]): SelectionSummary {
  if (isAndroid() && ScreenTime.setBlockedPackages) ScreenTime.setBlockedPackages(normalizeSelection(packages));
  return ScreenTime.getSelectionSummary();
}

/** What's saved natively (Android), so the screen shows armed/Brick/mode after a restart. */
export function savedFocusState(): { armed: boolean; brick: boolean; mode: FocusMode } | null {
  const s = isAndroid() ? ScreenTime.getFocusState?.() : undefined;
  return s ? { armed: s.armed, brick: s.brick, mode: s.honor ? "honor" : "proof" } : null;
}

export function setMode(mode: FocusMode) {
  ScreenTime.setHonorMode(mode === "honor");
}

async function currentCoords() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") throw new Error("location_denied");
  const pos = await Location.getLastKnownPositionAsync();
  const loc = pos ?? (await Location.getCurrentPositionAsync({}));
  return { lat: loc.coords.latitude, lng: loc.coords.longitude };
}

/**
 * Arm the five prayer windows for today. Returns how many were scheduled.
 * On Android this only re-arms a schedule the user turned on (it's called on
 * every launch); use enableFocus() for the user's own "Arm" tap.
 */
export async function armForToday(cfg?: PrayerConfig): Promise<number> {
  if (isAndroid()) return armAndroid(cfg, false);
  if (!(await ensureAuthorized())) return 0;
  cfg = cfg ?? (await getPrayerConfig());
  const { lat, lng } = await currentCoords();
  const windows = computeSalahWindows(lat, lng, new Date(), cfg);
  return ScreenTime.startSalahFocus(windows);
}

/** The user's "Arm" tap. */
export async function enableFocus(cfg?: PrayerConfig): Promise<number> {
  if (isAndroid()) return armAndroid(cfg, true);
  return armForToday(cfg);
}

async function armAndroid(cfg: PrayerConfig | undefined, userInitiated: boolean): Promise<number> {
  if (!isAuthorized()) return 0;
  if (!userInitiated && !ScreenTime.getFocusState?.().armed) return 0;
  cfg = cfg ?? (await getPrayerConfig());
  const { lat, lng } = await currentCoords();
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const today = computeSalahWindows(lat, lng, now, cfg);
  ScreenTime.startSalahFocus(buildAndroidSchedule(today, computeSalahWindows(lat, lng, tomorrow, cfg), now));
  return today.length;
}

export function disableFocus() {
  ScreenTime.stopSalahFocus();
}

/** Focus Session / Brick Mode: block right now, independent of prayer windows. */
export function blockNow() {
  ScreenTime.shieldNow();
}
export function unblockNow() {
  ScreenTime.clearShield();
}

/**
 * Call on app foreground. If the user tapped "I prayed" on the shield while the
 * app was closed, this returns the prayer timestamp (ms) once so the caller can
 * credit the streak + Noor score. Returns null if nothing is pending.
 */
export function consumePrayedFromShield(): number | null {
  const ts = ScreenTime.consumePrayedPending();
  return ts > 0 ? ts * 1000 : null;
}

export function readShieldCounters() {
  return ScreenTime.readCounters();
}
