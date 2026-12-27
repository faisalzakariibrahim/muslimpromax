/**
 * POST /api/admin/invite: emails beta invites to chosen waitlist entries.
 *
 * The caller's own access token is passed to the database, which only lets the
 * owner (with a second factor) claim anyone. Claiming first means a double
 * click can't send two emails; a failed send releases the claim.
 */
import { EMAIL_FROM, renderInvite } from "./email";
import { contactEmail } from "./site";
import { userRpc } from "./supabase";

type Row = { id: number; email: string; first_name: string | null; platform: string | null };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const link = (v: string | undefined) => (v?.trim().startsWith("https://") ? v.trim() : null);

export async function handleInvite(req: Request, pause = 600): Promise<Response> {
  const token = req.headers.get("authorization")?.match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1];
  if (!token) return json({ error: "Sign in again." }, 401);

  const body = (await req.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 50 || !ids.every((n) => Number.isSafeInteger(n) && n > 0)) {
    return json({ error: "Pick 1 to 50 people." }, 400);
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const ios = link(process.env.IOS_INVITE_URL);
  const android = link(process.env.ANDROID_INVITE_URL);
  if (!resendKey) return json({ error: "Set RESEND_API_KEY in Vercel first. Nobody was marked as invited." }, 503);
  if (!ios && !android) {
    return json({ error: "Set IOS_INVITE_URL or ANDROID_INVITE_URL in Vercel first. Nobody was marked as invited." }, 503);
  }

  const claim = await userRpc<Row[]>("admin_claim_invites", { p_ids: ids }, token);
  if (claim.error || !claim.data) {
    return claim.error === "not_admin" ? json({ error: "Not allowed." }, 403) : json({ error: "Couldn't reach the database." }, 502);
  }

  const failed: { id: number; email: string; why: string }[] = [];
  let sent = 0;
  for (const row of claim.data) {
    const links = row.platform === "ios" ? { ios } : row.platform === "android" ? { android } : { ios, android };
    if (!Object.values(links).some(Boolean)) {
      failed.push({ id: row.id, email: row.email, why: `no ${row.platform} invite link set` });
      continue;
    }
    if (sent && pause) await new Promise((r) => setTimeout(r, pause)); // Resend allows a few sends a second.
    const mail = renderInvite({ firstName: row.first_name, ...links, contactEmail: contactEmail() });
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `waitlist-invite/${row.id}/${new Date().toISOString().slice(0, 10)}`,
        },
        body: JSON.stringify({ from: EMAIL_FROM, to: [row.email], reply_to: contactEmail(), ...mail }),
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok) sent++;
      else failed.push({ id: row.id, email: row.email, why: `email service said ${r.status}` });
    } catch {
      failed.push({ id: row.id, email: row.email, why: "email service didn't answer" });
    }
  }
  if (failed.length) {
    const undo = await userRpc("admin_undo_invites", { p_ids: failed.map((f) => f.id) }, token);
    if (undo.error) console.error(`[admin] could not release ${failed.length} invite claims: ${undo.error}`);
  }
  return json({ sent, failed: failed.map(({ email, why }) => ({ email, why })), already: ids.length - claim.data.length });
}
