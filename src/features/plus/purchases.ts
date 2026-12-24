/**
 * MuslimProMax Plus purchases, through RevenueCat (react-native-purchases).
 *
 *  - Configured once at startup with this platform's PUBLIC SDK key
 *    (EXPO_PUBLIC_REVENUECAT_ANDROID_KEY / EXPO_PUBLIC_REVENUECAT_IOS_KEY).
 *  - The RevenueCat app user id is the Supabase user id, so the webhook can
 *    write the server-side `entitlements` row for the right person.
 *  - Needs a development or store build. In Expo Go and on the web the native
 *    module isn't there: the paywall says so, and on the web the server row
 *    (`entitlements`) still tells us who is Plus.
 *
 * The logic lives in purchasesCore.ts (unit tested); this file only binds it
 * to the platform.
 */
import { useEffect, useSyncExternalStore } from "react";
import { NativeModules, Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { supabase } from "@/lib/supabase";
import { FEATURES } from "@/lib/features";
import { createPurchasesController, PurchasesSdk, PurchaseResult, RestoreResult, PlusStatus } from "./purchasesCore";
import { isPlusEnforced } from "./gate";
import type { PlusOffering, PlusPackage } from "./pricing";

/** Plus features are locked for non-subscribers only when this is true. See gate.ts. */
export const plusEnforced = isPlusEnforced(process.env.EXPO_PUBLIC_PLUS_ENFORCED, FEATURES.plus);

function apiKey(): string | null {
  if (Platform.OS === "android") return process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? null;
  if (Platform.OS === "ios") return process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? null;
  return null;
}

function unavailableReason(): string | null {
  if (Platform.OS === "web") return "Subscribe in the MuslimProMax app for Android or iPhone.";
  if (Platform.OS !== "android" && Platform.OS !== "ios") return "Purchases need the installed app.";
  // Expo Go has no RevenueCat native module (the SDK would run in a mock "preview" mode).
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return "Purchases need the installed app, not Expo Go.";
  if (!NativeModules.RNPurchases) return "Purchases need the installed app.";
  return null;
}

function loadSdk(): PurchasesSdk | null {
  try {
    // Loaded lazily so Expo Go and the web never touch the native bridge.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("react-native-purchases");
    return (mod.default ?? mod) as PurchasesSdk;
  } catch {
    return null;
  }
}

/** Server truth (written by the revenuecat-webhook function). Users can read only their own row. */
async function fetchServerPlus(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("entitlements")
    .select("is_plus, expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return false;
  return !!data.is_plus && (!data.expires_at || new Date(data.expires_at).getTime() > Date.now());
}

const controller = createPurchasesController({
  loadSdk,
  apiKey: apiKey(),
  unavailableReason: unavailableReason(),
  fetchServerPlus,
});

let bootstrapped = false;

/**
 * Call once from the root layout. Follows Supabase auth: logs the RevenueCat
 * user in on sign-in and out on sign-out.
 */
export function startPurchases(): void {
  if (bootstrapped || !FEATURES.plus) return;
  bootstrapped = true;
  supabase.auth
    .getSession()
    .then(({ data }) => controller.identify(data.session?.user.id ?? null))
    .catch(() => controller.identify(null));
  supabase.auth.onAuthStateChange((_event, session) => {
    controller.identify(session?.user.id ?? null);
  });
}

export type UsePlus = {
  /** Active "plus" entitlement. */
  isPlus: boolean;
  /** Whether Plus features are locked for non-subscribers in this build. */
  enforced: boolean;
  /** Still checking the subscription or loading prices. */
  loading: boolean;
  status: PlusStatus;
  /** True when this build can sell (installed app with a key). */
  available: boolean;
  unavailableReason: string | null;
  offerings: PlusOffering | null;
  error: string | null;
  purchase: (pkg: PlusPackage) => Promise<PurchaseResult>;
  restore: () => Promise<RestoreResult>;
};

export function usePlus(): UsePlus {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => {
    startPurchases();
  }, []);
  return {
    isPlus: snap.isPlus,
    enforced: plusEnforced,
    loading: FEATURES.plus && (snap.status === "idle" || snap.status === "loading"),
    status: snap.status,
    available: snap.unavailableReason === null,
    unavailableReason: snap.unavailableReason,
    offerings: snap.offering,
    error: snap.error,
    purchase: (pkg) => controller.purchase(pkg.id),
    restore: controller.restore,
  };
}

export const refreshOfferings = () => controller.refreshOffering();
