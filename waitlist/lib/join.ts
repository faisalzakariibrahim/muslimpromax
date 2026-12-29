/**
 * The sign-up handler behind POST /api/join, kept out of the route file so it
 * can be tested without Next.js.
 *
 * Order of work:
 *   1. honeypot and input limits;
 *   2. per-IP limit (5 per 10 minutes), only when SUPABASE_SERVICE_ROLE_KEY is set;
 *   3. join_waitlist;
 *   4. a NEW sign-up gets its code back and a welcome email; an email that is
 *      already on the list gets NO code in the response (that would let anyone
 *      look up someone else's place), only a reminder email with their link.
 *      Emails are sent after the response
 *      (Next's `after`), so the visitor never waits for it and a failed email
 *      never fails the sign-up. Needs RESEND_API_KEY and SUPABASE_SERVICE_ROLE_KEY;
 *      without either, it is skipped (logged once).
 */
import { createHmac } from "node:crypto";
import { EMAIL_FROM, renderConfirmation } from "./email";
import { contactEmail, siteUrl } from "./site";
import { adminRpc, joinWaitlist, serviceKey } from "./supabase";

export const IP_LIMIT = 5;
export const IP_WINDOW_SECONDS = 600;
const RESEND_URL = "https://api.resend.com/emails";

/** Runs work after the response is sent. In the route this is Next's `after`. */
export type Defer = (task: () => Promise<void>) => void;

const json = (body: unknown, status = 200) => Response.json(body, { status });

const warned = new Set<string>();
function warnOnce(key: string, msg: string) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[waitlist] ${msg}`);
}
/** For tests. */
export function resetWarnings() {
  warned.clear();
}

/**
 * The visitor's IP. Vercel and Hostinger both overwrite x-real-ip, so clients
 * can't fake it. x-forwarded-for is only a fallback, and only its last entry:
 * earlier ones are whatever the client chose to send.
 */
export function clientIp(req: Request): string | null {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = req.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  return fwd || null;
}

/** Keyed SHA-256 of the IP, so the stored value can't be reversed by trying every address. */
export function hashIp(ip: string, secret: string, scope = "waitlist-ip"): string {
  return createHmac("sha256", secret).update(`${scope}:${ip}`).digest("hex");
}

export const LOOKUP_LIMIT = 30;
export const LOOKUP_WINDOW_SECONDS = 600;

/**
 * True if this visitor may open another status page now (30 per 10 minutes per
 * IP), so personal codes can't be guessed through /w/CODE. Counted apart from
 * sign-ups. Fails open if the check can't run.
 */
export async function lookupAllowed(h: Headers): Promise<boolean> {
  const key = serviceKey();
  if (!key) return true;
  const ip = clientIp(new Request("http://local/", { headers: h }));
  if (!ip) return true;
  const secret = process.env.IP_HASH_SECRET?.trim() || key;
  const res = await adminRpc<boolean>(
    "waitlist_ip_allowed",
    { p_ip_hash: hashIp(ip, secret, "waitlist-lookup"), p_limit: LOOKUP_LIMIT, p_window_seconds: LOOKUP_WINDOW_SECONDS },
    1500,
  );
  return res.error ? true : res.data !== false;
}

/** True if this IP may sign up now. Fails open: if the check can't run, the sign-up goes ahead. */
async function ipAllowed(req: Request): Promise<boolean> {
  const key = serviceKey();
  if (!key) {
    warnOnce("ip", "SUPABASE_SERVICE_ROLE_KEY is not set: the per-IP sign-up limit is off.");
    return true;
  }
  const ip = clientIp(req);
  if (!ip) return true;
  const secret = process.env.IP_HASH_SECRET?.trim() || key;
  const res = await adminRpc<boolean>(
    "waitlist_ip_allowed",
    { p_ip_hash: hashIp(ip, secret), p_limit: IP_LIMIT, p_window_seconds: IP_WINDOW_SECONDS },
    1500,
  );
  if (res.error) {
    warnOnce("ip-error", `per-IP limit check failed (${res.error}); letting sign-ups through.`);
    return true;
  }
  return res.data !== false;
}

export type ConfirmationJob = {
  email: string;
  firstName: string;
  code: string;
  position: number;
  total: number;
  /** "reminder": the email was already on the list; send their link again (at most once a day). */
  kind?: "welcome" | "reminder";
};

/** True when emails can be sent at all (both keys configured). */
export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY?.trim() && serviceKey());

/**
 * Sends one waitlist email. A welcome goes out at most once per person; a
 * reminder at most once per 24 hours. Never throws.
 */
export async function sendConfirmation(job: ConfirmationJob): Promise<"sent" | "skipped" | "failed"> {
  const reminder = job.kind === "reminder";
  const claimFn = reminder ? "mark_waitlist_link_resent" : "mark_waitlist_confirmation_sent";
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey || !serviceKey()) {
    warnOnce("email", "RESEND_API_KEY or SUPABASE_SERVICE_ROLE_KEY is not set: confirmation emails are off.");
    return "skipped";
  }
  try {
    // Claim first: only the first claim for this code sends, so nothing goes out twice.
    const claim = await adminRpc<boolean>(claimFn, { p_code: job.code });
    if (claim.error) {
      console.error(`[waitlist] could not record confirmation for ${job.code}: ${claim.error}`);
      return "failed";
    }
    if (claim.data !== true) return "skipped";

    const contact = contactEmail();
    const mail = renderConfirmation({
      firstName: job.firstName,
      code: job.code,
      position: job.position,
      total: job.total,
      siteUrl: siteUrl(),
      contactEmail: contact,
      kind: job.kind,
    });
    let ok = false;
    let why = "";
    try {
      const r = await fetch(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
          // Resend drops a repeat of the same key for 24 hours: a second guard against doubles.
          "Idempotency-Key": reminder
            ? `waitlist-link/${job.code}/${new Date().toISOString().slice(0, 10)}`
            : `waitlist-confirmation/${job.code}`,
        },
        body: JSON.stringify({
          from: EMAIL_FROM,
          to: [job.email],
          reply_to: contact,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          headers: { "List-Unsubscribe": `<mailto:${contact}?subject=Remove%20me%20from%20the%20waitlist>` },
        }),
        signal: AbortSignal.timeout(8000),
      });
      ok = r.ok;
      if (!ok) why = `http_${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`;
    } catch (e) {
      why = e instanceof Error ? e.name : "network_error";
    }
    if (ok) return "sent";

    console.error(`[waitlist] confirmation email for ${job.code} failed: ${why}`);
    // Release the claim so confirmation_sent_at stays truthful.
    await adminRpc(claimFn, { p_code: job.code, p_undo: true });
    return "failed";
  } catch (e) {
    console.error(`[waitlist] confirmation email for ${job.code} failed:`, e);
    return "failed";
  }
}

export async function handleJoin(req: Request, defer: Defer): Promise<Response> {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "bad_request" }, 400);
  // Honeypot: real people never fill the hidden "website" field.
  if ((body as Record<string, unknown>).website) return json({ ok: true });

  const b = body as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const email = str(b.email, 254);
  if (!email) return json({ error: "That email doesn't look right." }, 400);

  // Every waitlist lookup needs the server key (migration 0014). Without it, say so plainly.
  if (!serviceKey()) {
    warnOnce("no-key", "SUPABASE_SERVICE_ROLE_KEY is not set: sign-ups are off.");
    return json({ error: "The waitlist isn't open yet. Please try again soon." }, 503);
  }

  if (!(await ipAllowed(req))) {
    return json({ error: "That's a lot of sign-ups from one place. Please wait a few minutes and try again." }, 429);
  }

  // Vercel tells us the visitor's country; used only for "where is demand" counts.
  const country = str(b.country, 80) || req.headers.get("x-vercel-ip-country") || "";
  const firstName = str(b.firstName, 40);

  const { data, error } = await joinWaitlist({
    email,
    firstName,
    platform: str(b.platform, 10),
    city: str(b.city, 80),
    country,
    ref: str(b.ref, 12),
  });
  if (error || !data) {
    const msg = /invalid_email/.test(error ?? "")
      ? "That email doesn't look right."
      : /busy/.test(error ?? "")
        ? "Lots of people are joining right now. Try again in a minute."
        : "Something went wrong. Please try again.";
    return json({ error: msg }, /invalid_email/.test(error ?? "") ? 400 : 503);
  }

  const job: ConfirmationJob = {
    email,
    firstName,
    code: data.code,
    position: data.position,
    total: data.total,
    kind: data.already_joined ? "reminder" : "welcome",
  };
  defer(async () => {
    await sendConfirmation(job);
  });

  // Never hand back the personal code of an email that was already on the list:
  // whoever typed it may not own it. The owner gets their link by email instead.
  if (data.already_joined) return json({ already: true, emailed: emailConfigured() });
  return json({ code: data.code });
}
