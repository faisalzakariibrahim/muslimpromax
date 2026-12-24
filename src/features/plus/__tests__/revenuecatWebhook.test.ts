import { isAuthorized, planEvent, RcEvent, userIdOf } from "../../../../supabase/functions/revenuecat-webhook/events";

const USER = "11111111-2222-4333-8444-555555555555";
const T = Date.UTC(2027, 0, 1);
const EXP = T + 7 * 86400_000;

const ev = (e: RcEvent) => ({ api_version: "1.0", event: { id: "evt-1", app_user_id: USER, event_timestamp_ms: T, entitlement_ids: ["plus"], product_id: "plus:monthly", period_type: "NORMAL", expiration_at_ms: EXP, ...e } });

describe("webhook event → entitlement row", () => {
  it.each(["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "CANCELLATION", "BILLING_ISSUE", "SUBSCRIPTION_EXTENDED"])(
    "%s keeps access until expiry",
    (type) => {
      expect(planEvent(ev({ type }))).toEqual({
        kind: "upsert",
        row: {
          user_id: USER,
          is_plus: true,
          product_id: "plus:monthly",
          period_type: "normal",
          expires_at: new Date(EXP).toISOString(),
          source_event_id: "evt-1",
          source_event_at: new Date(T).toISOString(),
        },
      });
    }
  );

  it("records a free trial", () => {
    const p = planEvent(ev({ type: "INITIAL_PURCHASE", period_type: "TRIAL" }));
    expect(p.kind === "upsert" && p.row.period_type).toBe("trial");
  });

  it("EXPIRATION ends access", () => {
    const p = planEvent(ev({ type: "EXPIRATION" }));
    expect(p.kind === "upsert" && p.row.is_plus).toBe(false);
  });

  it("PRODUCT_CHANGE records the new product", () => {
    const p = planEvent(ev({ type: "PRODUCT_CHANGE", product_id: "plus:monthly", new_product_id: "plus:yearly" }));
    expect(p.kind === "upsert" && p.row).toMatchObject({ is_plus: true, product_id: "plus:yearly" });
  });

  it("a refund (CANCELLATION with the refund time as expiry) ends access at that time", () => {
    const refundedAt = T - 1000;
    const p = planEvent(ev({ type: "CANCELLATION", expiration_at_ms: refundedAt }));
    expect(p.kind === "upsert" && p.row.expires_at).toBe(new Date(refundedAt).toISOString());
  });

  it("TRANSFER moves Plus between known users only", () => {
    expect(
      planEvent({ event: { id: "evt-2", type: "TRANSFER", event_timestamp_ms: T, transferred_from: ["$RCAnonymousID:abc", USER], transferred_to: [USER.replace("1111", "2222")] } })
    ).toEqual({ kind: "transfer", from: [USER], to: [USER.replace("1111", "2222")], eventId: "evt-2", eventAt: new Date(T).toISOString() });
    expect(planEvent({ event: { id: "e", type: "TRANSFER", transferred_from: ["$RCAnonymousID:a"], transferred_to: ["$RCAnonymousID:b"] } }).kind).toBe("ignore");
  });

  it("ignores test pings, other entitlements, anonymous buyers and unknown types", () => {
    expect(planEvent(ev({ type: "TEST" }))).toEqual({ kind: "ignore", reason: "test_event" });
    expect(planEvent(ev({ type: "RENEWAL", entitlement_ids: ["other"] }))).toEqual({ kind: "ignore", reason: "other_entitlement" });
    expect(planEvent(ev({ type: "RENEWAL", app_user_id: "$RCAnonymousID:abc", original_app_user_id: "$RCAnonymousID:abc", aliases: [] }))).toEqual({
      kind: "ignore",
      reason: "anonymous_user",
    });
    expect(planEvent(ev({ type: "SUBSCRIPTION_PAUSED" })).kind).toBe("ignore");
    expect(planEvent(ev({ type: "RENEWAL", id: "" }))).toEqual({ kind: "ignore", reason: "no_event_id" });
    expect(planEvent(null).kind).toBe("ignore");
    expect(planEvent({}).kind).toBe("ignore");
  });

  it("finds the Supabase user among aliases, lower-cased", () => {
    expect(userIdOf({ app_user_id: "$RCAnonymousID:x", aliases: ["$RCAnonymousID:x", USER.toUpperCase()] })).toBe(USER);
  });

  it("stamps an event without a timestamp with now", () => {
    const now = T + 5000;
    const p = planEvent(ev({ type: "RENEWAL", event_timestamp_ms: undefined }), now);
    expect(p.kind === "upsert" && p.row.source_event_at).toBe(new Date(now).toISOString());
  });
});

describe("webhook authorization", () => {
  it("accepts the exact value or Bearer + value", () => {
    expect(isAuthorized("s3cret-value", "s3cret-value")).toBe(true);
    expect(isAuthorized("Bearer s3cret-value", "s3cret-value")).toBe(true);
    expect(isAuthorized("Bearer s3cret-value", "Bearer s3cret-value")).toBe(true);
  });
  it("rejects anything else", () => {
    expect(isAuthorized("s3cret-valuX", "s3cret-value")).toBe(false);
    expect(isAuthorized("", "s3cret-value")).toBe(false);
    expect(isAuthorized(null, "s3cret-value")).toBe(false);
    expect(isAuthorized("anything", "")).toBe(false);
  });
});
