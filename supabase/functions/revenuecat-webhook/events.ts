// RevenueCat webhook → `entitlements` rows. Pure TypeScript with no imports,
// so Jest tests it directly (supabase/functions/revenuecat-webhook/__tests__).
//
// Event reference: https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields

export const ENTITLEMENT_ID = "plus";

export type RcEvent = {
  id?: string;
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  product_id?: string | null;
  new_product_id?: string | null;
  entitlement_ids?: string[] | null;
  entitlement_id?: string | null;
  period_type?: string | null;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number | null;
  transferred_from?: string[] | null;
  transferred_to?: string[] | null;
  environment?: string | null;
};

export type EntitlementRow = {
  user_id: string;
  is_plus: boolean;
  product_id: string | null;
  period_type: "trial" | "normal";
  expires_at: string | null;
  source_event_id: string;
  source_event_at: string;
};

export type Plan =
  | { kind: "ignore"; reason: string }
  | { kind: "upsert"; row: EntitlementRow }
  | { kind: "transfer"; from: string[]; to: string[]; eventId: string; eventAt: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only Supabase user ids map to rows; anonymous RevenueCat ids ($RCAnonymousID:…) don't. */
export function isUserId(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

/** The Supabase user an event is about: app_user_id first, then the ids it is aliased to. */
export function userIdOf(e: RcEvent): string | null {
  const ids = [e.app_user_id, e.original_app_user_id, ...(Array.isArray(e.aliases) ? e.aliases : [])];
  return (ids.find(isUserId) as string | undefined)?.toLowerCase() ?? null;
}

/** Events that leave the subscriber with access (until expires_at). */
const GRANTS = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "PRODUCT_CHANGE",
  "UNCANCELLATION",
  "NON_RENEWING_PURCHASE",
  "SUBSCRIPTION_EXTENDED",
  "TEMPORARY_ENTITLEMENT_GRANT",
  "REFUND_REVERSED",
  // Auto-renew turned off, or a refund: access lasts until expiration_at_ms
  // (RevenueCat sets it to the refund time for refunds).
  "CANCELLATION",
  // Payment failed: access continues through any grace period, which
  // expiration_at_ms reflects.
  "BILLING_ISSUE",
]);

function iso(ms: number | null | undefined): string | null {
  return typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

function concernsPlus(e: RcEvent): boolean {
  if (Array.isArray(e.entitlement_ids)) return e.entitlement_ids.includes(ENTITLEMENT_ID);
  if (typeof e.entitlement_id === "string") return e.entitlement_id === ENTITLEMENT_ID;
  // Older payloads may omit it; every product in this app unlocks Plus.
  return true;
}

/**
 * Decide what one webhook body does. `now` stamps events that carry no
 * timestamp (RevenueCat always sends one; this is a guard).
 */
export function planEvent(body: unknown, now: number = Date.now()): Plan {
  const e = (body as { event?: RcEvent } | null)?.event;
  if (!e || typeof e !== "object") return { kind: "ignore", reason: "no_event" };
  const type = typeof e.type === "string" ? e.type : "";
  if (!type) return { kind: "ignore", reason: "no_type" };
  if (type === "TEST") return { kind: "ignore", reason: "test_event" };
  if (typeof e.id !== "string" || !e.id) return { kind: "ignore", reason: "no_event_id" };

  const eventId = e.id;
  const eventAt = iso(e.event_timestamp_ms) ?? new Date(now).toISOString();

  if (type === "TRANSFER") {
    const from = (e.transferred_from ?? []).filter(isUserId).map((x) => x.toLowerCase());
    const to = (e.transferred_to ?? []).filter(isUserId).map((x) => x.toLowerCase());
    if (!from.length && !to.length) return { kind: "ignore", reason: "no_known_users" };
    return { kind: "transfer", from, to, eventId, eventAt };
  }

  const isGrant = GRANTS.has(type);
  if (!isGrant && type !== "EXPIRATION") return { kind: "ignore", reason: `unhandled_${type.toLowerCase()}` };
  if (!concernsPlus(e)) return { kind: "ignore", reason: "other_entitlement" };

  const userId = userIdOf(e);
  if (!userId) return { kind: "ignore", reason: "anonymous_user" };

  const period = (e.period_type ?? "").toUpperCase();
  return {
    kind: "upsert",
    row: {
      user_id: userId,
      is_plus: isGrant,
      product_id: (type === "PRODUCT_CHANGE" && e.new_product_id) || e.product_id || null,
      period_type: period === "TRIAL" || period === "INTRO" ? "trial" : "normal",
      expires_at: iso(e.expiration_at_ms),
      source_event_id: eventId,
      source_event_at: eventAt,
    },
  };
}

/** Constant-time string compare (length is not secret). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * RevenueCat sends the Authorization value configured in its dashboard
 * verbatim. Accept it either exactly or as "Bearer <secret>".
 */
export function isAuthorized(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!header || !secret) return false;
  const bare = header.replace(/^Bearer\s+/i, "");
  // Evaluate both so timing doesn't reveal which form matched.
  const a = safeEqual(header, secret);
  const b = safeEqual(bare, secret);
  return a || b;
}
