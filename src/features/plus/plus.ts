/**
 * MuslimProMax Plus: copy and the public entitlement API.
 *
 * Plus unlocks Proof Mode (AI photo check) and Salah Focus (app locking).
 * Everything else is free, always.
 *
 * Purchases go through RevenueCat (purchases.ts). Whether Plus features are
 * actually locked for non-subscribers is decided in gate.ts: until a build
 * sets EXPO_PUBLIC_PLUS_ENFORCED=true (and `plus` is on in features.json),
 * Plus features stay unlocked for everyone as "early access".
 */

export { usePlus, startPurchases, plusEnforced } from "./purchases";
export type { UsePlus } from "./purchases";
export { canUse, gateDecision } from "./gate";
export type { PlusFeature } from "./gate";

/** What Plus adds. Keep in sync with PLAN_FEATURES. */
export const PERKS = [
  "AI Proof Mode: verify a prayer with one photo",
  "Salah Focus: lock distracting apps at prayer time",
];

/** The Free vs Plus comparison shown on the paywall and in the You tab. */
export const PLAN_FEATURES: { label: string; free: boolean }[] = [
  { label: "Prayer times, reminders & Qibla", free: true },
  { label: "Prayer log, streaks & Noor", free: true },
  { label: "Prayer Circles, reactions & challenges", free: true },
  { label: "Qur'an, Du'a & Adhkar, Tasbih", free: true },
  { label: "Ramadan mode & Period Pause", free: true },
  { label: "AI Proof Mode", free: false },
  { label: "Salah Focus app locking", free: false },
];

/** Devotional content and community are never gated. */
export const ALWAYS_FREE = "Prayer times, circles, Qur'an, Du'a, Tasbih and Qibla stay free, always.";

/** Shown while Plus is labeled but not enforced (EXPO_PUBLIC_PLUS_ENFORCED unset). */
export const EARLY_ACCESS = "Early access: Plus features are unlocked for everyone for now.";

/** Shown on a locked Plus feature once enforcement is on. */
export const LOCKED_HINT = "Part of Plus. Try it free for 7 days.";
