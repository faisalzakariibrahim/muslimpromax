import { useEffect, useState } from "react";

/**
 * MuslimProMax Plus — entitlement layer.
 *
 * Everything that asks "is this user Plus?" goes through here, so the purchase
 * provider (RevenueCat, StoreKit directly, …) can be dropped in by editing this
 * file only.
 *
 * Until a provider is wired in, `purchasesEnabled` is false: no feature is
 * gated (Plus features stay unlocked for everyone) and the paywall says
 * purchases aren't available in this build. Nobody can be charged, and nobody
 * gets locked out of something they can't buy.
 */

export type PlanId = "year" | "month";

export type Plan = {
  id: PlanId;
  name: string;
  sub: string;
  price: string;
  badge?: string;
};

/** Prototype pricing: $39.99/yr with a 7-day trial, or $5.99/mo. */
export const PLANS: Plan[] = [
  { id: "year", name: "Yearly", sub: "7 days free, then $39.99/yr", price: "$3.33/mo", badge: "SAVE 44%" },
  { id: "month", name: "Monthly", sub: "Cancel anytime", price: "$5.99/mo" },
];

export const PERKS = [
  "Salah Focus + Brick Mode",
  "AI Proof Mode verification",
  "Unlimited circles + weekly challenges",
  "Widgets, Live Activities, Ramadan mode",
];

/** Devotional content is never gated. */
export const ALWAYS_FREE = "Qur'an, Dua, Tasbih and prayer times stay free, always.";

export type PlusFeature = "proof" | "brick";

/** True once a purchase provider is configured for this build. */
export const purchasesEnabled = false;

export type PlusState = {
  /** The user has an active Plus entitlement. */
  isPlus: boolean;
  /** Whether Plus features are actually gated in this build. */
  enforced: boolean;
  loading: boolean;
};

async function fetchEntitlement(): Promise<boolean> {
  // Provider hook-in point: return the active "plus" entitlement.
  return false;
}

export function usePlus(): PlusState {
  const [isPlus, setIsPlus] = useState(false);
  const [loading, setLoading] = useState(purchasesEnabled);
  useEffect(() => {
    if (!purchasesEnabled) return;
    let alive = true;
    fetchEntitlement()
      .then((v) => alive && setIsPlus(v))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);
  return { isPlus, enforced: purchasesEnabled, loading };
}

/** Can the user use this feature right now? */
export function canUse(_feature: PlusFeature, state: Pick<PlusState, "isPlus" | "enforced">): boolean {
  return !state.enforced || state.isPlus;
}

export class PurchasesUnavailable extends Error {
  constructor() {
    super("Purchases aren't set up in this build yet.");
    this.name = "PurchasesUnavailable";
  }
}

export async function purchase(_plan: PlanId): Promise<boolean> {
  if (!purchasesEnabled) throw new PurchasesUnavailable();
  return false;
}

export async function restorePurchases(): Promise<boolean> {
  if (!purchasesEnabled) throw new PurchasesUnavailable();
  return false;
}
