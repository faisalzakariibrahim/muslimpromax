/**
 * The sign-up handler behind POST /api/join, kept out of the route file so it
 * can be tested without Next.js.
 *
 * Order of work:
 *   1. honeypot and input limits;
 *   2. per-IP limit (5 per 10 minutes), only when SUPABASE_SERVICE_ROLE_KEY is set;
 *   3. join_waitlist;
 *   4. for a NEW sign-up only, the confirmation email is sent after the response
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

/** The visitor's IP as Vercel reports it. Vercel overwrites these headers, so clients can't fake them. */
export function clientIp(req: Request): string | null {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || null;
}

/** Keyed SHA-256 of the IP, so the stored value can't be reversed by trying every address. */
export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(`waitlist-ip:${ip}`).digest("hex");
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

export type ConfirmationJob = { email: string; firstName: string; code: string; position: number; total: number };

/** Sends one confirmation email, at most once per person. Never throws. */
export async function sendConfirmation(job: ConfirmationJob): Promise<"sent" | "skipped" | "failed"> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey || !serviceKey()) {
    warnOnce("email", "RESEND_API_KEY or SUPABASE_SERVICE_ROLE_KEY is not set: confirmation emails are off.");
    return "skipped";
  }
  try {
    // Claim first: only the first claim for this code sends, so nothing goes out twice.
    const claim = await adminRpc<boolean>("mark_waitlist_confirmation_sent", { p_code: job.code });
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
          "Idempotency-Key": `waitlist-confirmation/${job.code}`,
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
    await adminRpc("mark_waitlist_confirmation_sent", { p_code: job.code, p_undo: true });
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

  if (!data.already_joined) {
    const job: ConfirmationJob = { email, firstName, code: data.code, position: data.position, total: data.total };
    defer(async () => {
      await sendConfirmation(job);
    });
  }
  return json({ code: data.code, already: data.already_joined });
}
