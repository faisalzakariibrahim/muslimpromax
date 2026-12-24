/**
 * Server-side calls to the waitlist functions in Supabase.
 *
 * - Public (publishable key): join_waitlist, waitlist_status. The key is public
 *   by design; the table itself is private and only these functions touch it.
 * - Server only (service-role key, SUPABASE_SERVICE_ROLE_KEY in Vercel):
 *   mark_waitlist_confirmation_sent, waitlist_ip_allowed. Never expose this key
 *   to the browser (no NEXT_PUBLIC_ prefix).
 */
const DEFAULT_URL = "https://fuyvrcfejiwwqttcqdfa.supabase.co";
const DEFAULT_ANON = "sb_publishable_u8NCKn25BzwU73yPQfMlaA_aPJ2arAP";

const supabaseUrl = () => (process.env.SUPABASE_URL || DEFAULT_URL).replace(/\/+$/, "");
const anonKey = () => process.env.SUPABASE_ANON_KEY || DEFAULT_ANON;
/** The service-role key, or null when it isn't configured. */
export const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;

async function rpc<T>(
  fn: string,
  body: Record<string, unknown>,
  opts: { key?: string; timeoutMs?: number } = {},
): Promise<{ data?: T; error?: string }> {
  const key = opts.key ?? anonKey();
  try {
    const r = await fetch(`${supabaseUrl()}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined,
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return { error: String(j?.message ?? `http_${r.status}`) };
    }
    return { data: (await r.json()) as T };
  } catch (e) {
    return { error: e instanceof Error ? e.name || e.message : "network_error" };
  }
}

/** Calls a server-only function with the service-role key. Errors if the key is missing. */
export function adminRpc<T>(fn: string, body: Record<string, unknown>, timeoutMs = 5000) {
  const key = serviceKey();
  if (!key) return Promise.resolve({ error: "no_service_key" } as { data?: T; error?: string });
  return rpc<T>(fn, body, { key, timeoutMs });
}

export type JoinResult = { code: string; position: number; referrals: number; total: number; already_joined: boolean };
export type Status = { first_name: string | null; position: number; referrals: number; total: number };

export async function joinWaitlist(p: {
  email: string;
  firstName?: string;
  platform?: string;
  city?: string;
  country?: string;
  ref?: string;
}) {
  const res = await rpc<JoinResult[]>("join_waitlist", {
    p_email: p.email,
    p_first_name: p.firstName || null,
    p_platform: p.platform || null,
    p_city: p.city || null,
    p_country: p.country || null,
    p_ref: p.ref || null,
  });
  return res.error ? { error: res.error } : { data: res.data?.[0] };
}

export async function waitlistStatus(code: string) {
  if (!/^[A-Z0-9]{6,12}$/i.test(code)) return null;
  const res = await rpc<Status[]>("waitlist_status", { p_code: code });
  return res.data?.[0] ?? null;
}

/** Early-access group size: the top of the list gets the TestFlight beta first. */
export const EARLY_ACCESS = 200;
