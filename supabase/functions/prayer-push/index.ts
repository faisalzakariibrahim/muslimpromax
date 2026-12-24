// Prayer alerts for the website when it is closed.
//
//   GET   the public key a browser needs to subscribe
//   POST  send every alert that is due (called each minute by the database)
//
// Anyone may call this: a call can only send alerts that are already due, and
// each is taken from the table as it is sent, so nothing can be sent twice.
// The pushes are empty; the browser fills in the words (see public/sw.js).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { Keys, newKeys, pushHeaders } from "./vapid.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

/** Compares without stopping at the first different character. */
function timingSafeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

let cached: Keys | null = null;
/** Made here on first use and kept in a table only the server can read. */
async function keys(): Promise<Keys> {
  if (cached) return cached;
  const read = async () => {
    const { data, error } = await admin.from("push_keys").select("public_key, private_jwk").maybeSingle();
    if (error) throw error;
    return data;
  };
  let row = await read();
  if (!row) {
    const k = await newKeys();
    await admin.from("push_keys").upsert({ public_key: k.publicKey, private_jwk: k.privateJwk }, { onConflict: "id", ignoreDuplicates: true });
    row = await read();
  }
  return (cached = { publicKey: row!.public_key, privateJwk: row!.private_jwk });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method === "GET") return json({ key: (await keys()).publicKey });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    // Optional shared secret for the scheduler (see supabase/live/push_schedule.sql).
    // Unset, anyone may ask for due alerts to go out, which can't send early or twice.
    const secret = Deno.env.get("PUSH_CRON_SECRET");
    if (secret && !timingSafeEqual(req.headers.get("x-cron-secret") ?? "", secret)) return json({ error: "unauthorized" }, 401);

    const { data, error } = await admin.rpc("take_due_push");
    if (error) throw error;
    const due = (data ?? []) as { device_id: string; endpoint: string }[];
    if (!due.length) return json({ sent: 0 });
    const k = await keys();

    let sent = 0;
    const gone: string[] = [];
    const queue = [...due];
    const worker = async () => {
      for (let d = queue.pop(); d; d = queue.pop()) {
        try {
          const r = await fetch(d.endpoint, { method: "POST", headers: await pushHeaders(d.endpoint, k), signal: AbortSignal.timeout(10_000), redirect: "error" });
          await r.body?.cancel();
          if (r.ok) sent++;
          else if (r.status === 404 || r.status === 410) gone.push(d.device_id);
          else console.error("prayer-push:", new URL(d.endpoint).host, r.status);
        } catch (e) {
          console.error("prayer-push:", new URL(d.endpoint).host, (e as Error).name);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(20, due.length) }, worker));
    // The person turned notifications off or removed the app from that browser.
    if (gone.length) await admin.from("push_devices").delete().in("id", gone);
    return json({ sent });
  } catch (e) {
    console.error("prayer-push: server error", e);
    return json({ error: "server_error" }, 500);
  }
});
