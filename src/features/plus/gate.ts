/**
 * Who may use a Plus feature. Pure, so it is unit tested.
 *
 * Enforcement is OFF unless BOTH are true:
 *  - `plus` is on in src/lib/features.json (the paywall and badges are shown), and
 *  - the build sets EXPO_PUBLIC_PLUS_ENFORCED=true (EAS env).
 * While it is off, Plus features stay unlocked for everyone ("early access"),
 * so builds made before the store products are live never lock anyone out of
 * something they can't buy. See docs/PAYMENTS.md.
 */

export type PlusFeature = "proof" | "brick";

export function isPlusEnforced(flag: string | undefined | null, plusFeatureOn: boolean): boolean {
  return plusFeatureOn && (flag ?? "").trim().toLowerCase() === "true";
}

export type GateState = { isPlus: boolean; enforced: boolean; loading: boolean };

/** allow: go ahead. paywall: show the paywall. wait: still checking the subscription. */
export type GateDecision = "allow" | "paywall" | "wait";

export function gateDecision(state: GateState): GateDecision {
  if (!state.enforced || state.isPlus) return "allow";
  return state.loading ? "wait" : "paywall";
}

/** Can the user use this feature right now? */
export function canUse(_feature: PlusFeature, state: GateState): boolean {
  return gateDecision(state) === "allow";
}
