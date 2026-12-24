// RevenueCat → Supabase: keeps `public.entitlements` in step with subscriptions.
//
// RevenueCat calls this for every subscription event. We check the shared
// Authorization value, map the event to a row (events.ts, unit tested) and
// write it through SQL functions that ignore replays and out-of-order events
// (migration 0013_entitlements.sql).
//
// Secrets (Dashboard → Edge Functions → Secrets, or `supabase secrets set`):
//   REVENUECAT_WEBHOOK_AUTH  - the exact Authorization value set in RevenueCat
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY - injected automatically
//
// Deploy WITHOUT Supabase JWT verification (RevenueCat has no Supabase token;
// the Authorization check below is the gate):
//   supabase functions deploy revenuecat-webhook --no-verify-jwt
//
// Replies 200 for events we handle or deliberately ignore, 401 for a bad
// Authorization value, and 500 when a write fails so RevenueCat retries.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { isAuthorized, planEvent } from "./events.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("REVENUECAT_WEBHOOK_AUTH");
  if (!secret) {
    console.error("revenuecat-webhook: REVENUECAT_WEBHOOK_AUTH is not set");
    return json({ error: "not_configured" }, 503);
  }
  if (!isAuthorized(req.headers.get("Authorization"), secret)) return json({ error: "unauthorized" }, 401);

  const body = await req.json().catch(() => null);
  const plan = planEvent(body);

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });

    if (plan.kind === "ignore") {
      console.log("revenuecat-webhook: ignored", plan.reason);
      return json({ ok: true, ignored: plan.reason });
    }

    if (plan.kind === "upsert") {
      const r = plan.row;
      const { data, error } = await admin.rpc("apply_entitlement_event", {
        p_user: r.user_id,
        p_is_plus: r.is_plus,
        p_product: r.product_id,
        p_period: r.period_type,
        p_expires: r.expires_at,
        p_event_id: r.source_event_id,
        p_event_at: r.source_event_at,
      });
      if (error) throw error;
      return json({ ok: true, applied: data === true });
    }

    const { data, error } = await admin.rpc("transfer_entitlement", {
      p_from: plan.from,
      p_to: plan.to,
      p_event_id: plan.eventId,
      p_event_at: plan.eventAt,
    });
    if (error) throw error;
    return json({ ok: true, moved: data });
  } catch (e) {
    console.error("revenuecat-webhook: write failed", (e as { message?: string })?.message ?? e);
    return json({ error: "server_error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
