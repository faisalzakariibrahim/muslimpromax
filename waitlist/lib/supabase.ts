/**
 * Server-side calls to the waitlist functions in Supabase (join_waitlist,
 * waitlist_status). The publishable key is public by design; the table itself
 * is private and only these two functions can touch it.
 */
const URL = process.env.SUPABASE_URL ?? "https://fuyvrcfejiwwqttcqdfa.supabase.co";
const KEY = process.env.SUPABASE_ANON_KEY ?? "sb_publishable_u8NCKn25BzwU73yPQfMlaA_aPJ2arAP";

async function rpc<T>(fn: string, body: Record<string, unknown>): Promise<{ data?: T; error?: string }> {
  const r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    return { error: String(j?.message ?? `http_${r.status}`) };
  }
  return { data: (await r.json()) as T };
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
