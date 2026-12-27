/**
 * The waitlist confirmation email: HTML (inline styles, table layout, so it
 * holds up in Gmail, Apple Mail and Outlook) plus a plain-text version.
 * Pure functions, no I/O: see lib/join.ts for sending.
 */

export const EMAIL_FROM = "MuslimProMax <hello@mail.muslimpromax.app>";

export type ConfirmationInput = {
  firstName?: string | null;
  code: string;
  position: number;
  total: number;
  siteUrl: string;
  contactEmail: string;
  /** "reminder": someone entered an email that's already on the list, so they get their link again. */
  kind?: "welcome" | "reminder";
};

export type RenderedEmail = { subject: string; html: string; text: string };

const C = {
  bg: "#070B1C",
  card: "#0E1530",
  line: "#1E2A4F",
  gold: "#F4CD7E",
  emerald: "#3DDC97",
  text: "#EDEFF7",
  muted: "#A7AECB",
};

/** Escapes text for HTML body and attribute contexts. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** First word of what they typed, without control characters; "friend" if empty. */
export function greetingName(raw?: string | null): string {
  const n = (raw ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .trim()
    .split(/\s+/)[0]
    ?.slice(0, 40);
  return n || "friend";
}

export function renderConfirmation(input: ConfirmationInput): RenderedEmail {
  const site = input.siteUrl.replace(/\/+$/, "");
  const code = input.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const invite = `${site}/?ref=${code}`;
  const status = `${site}/w/${code}`;
  const name = greetingName(input.firstName);
  const place = `#${input.position.toLocaleString("en-US")}`;
  const total = input.total.toLocaleString("en-US");
  const host = site.replace(/^https?:\/\//, "");
  const contact = input.contactEmail;

  const reminder = input.kind === "reminder";
  const subject = reminder ? "Your MuslimProMax waitlist link" : `You're ${place} on the MuslimProMax waitlist`;
  const intro = reminder
    ? "Someone (hopefully you) entered this email on the MuslimProMax waitlist. You're already on the list, so here are your links again. Your place in line:"
    : "You're on the MuslimProMax waitlist. Your place in line:";

  const text = [
    `As-salamu alaykum, ${name},`,
    "",
    `${intro} ${place} of ${total}.`,
    "",
    "Move up the list: every 3 friends who join with your personal link moves you up a level.",
    "",
    `Your invite link (share this one):`,
    invite,
    "",
    `Your place in line (keep this one to yourself):`,
    status,
    "",
    "MuslimProMax calls you to prayer by name, pauses distracting apps at salah, and keeps your circle praying together.",
    "",
    "The top of the list gets the beta first. We'll email you when it's your turn, in sha' Allah.",
    "",
    "MuslimProMax",
    "",
    "--",
    `You're getting this because this email address was used to join the waitlist at ${host}.`,
    `Didn't sign up, or want to be removed? Reply to this email or write to ${contact} and we'll delete your details.`,
  ].join("\n");

  const e = escapeHtml;
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const p = (s: string, extra = "") =>
    `<p style="margin:0 0 16px;font-family:${font};font-size:16px;line-height:24px;color:${C.text};${extra}">${s}</p>`;
  const button = (href: string, label: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;"><tr>` +
    `<td bgcolor="${C.gold}" style="border-radius:12px;background:${C.gold};">` +
    `<a href="${e(href)}" style="display:inline-block;padding:13px 22px;font-family:${font};font-size:16px;font-weight:700;color:${C.bg};text-decoration:none;border-radius:12px;">${e(label)}</a>` +
    `</td></tr></table>`;
  const linkBox = (href: string) =>
    `<p style="margin:0 0 22px;font-family:Menlo,Consolas,monospace;font-size:13px;line-height:20px;word-break:break-all;">` +
    `<a href="${e(href)}" style="color:${C.emerald};text-decoration:underline;">${e(href)}</a></p>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>${e(subject)}</title>
</head>
<body bgcolor="${C.bg}" text="${C.text}" style="margin:0;padding:0;background:${C.bg};color:${C.text};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};">You're ${e(place)} in line. Invite 3 friends to move up.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 4px 20px;font-family:${font};font-size:13px;font-weight:700;letter-spacing:3px;color:${C.gold};">MUSLIMPROMAX</td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:18px;padding:32px 28px;">
${p(`As-salamu alaykum, ${e(name)},`, `font-size:20px;line-height:28px;font-weight:700;color:${C.gold};`)}
${p(e(intro).replace(/&#39;/g, "&rsquo;"))}
<p style="margin:0 0 4px;font-family:${font};font-size:44px;line-height:52px;font-weight:800;color:${C.gold};">${e(place)}</p>
${p(`of ${e(total)} people waiting`, `font-size:14px;color:${C.muted};margin-bottom:24px;`)}
${p(`<strong style="color:${C.emerald};">Move up the list:</strong> every 3 friends who join with your personal link moves you up a level.`)}
${p("Your invite link, to share:", `font-size:14px;color:${C.muted};margin-bottom:8px;`)}
${button(invite, "Share your invite link")}
${linkBox(invite)}
${p("Your place in line, to keep to yourself:", `font-size:14px;color:${C.muted};margin-bottom:8px;`)}
${linkBox(status)}
${p("MuslimProMax calls you to prayer by name, pauses distracting apps at salah, and keeps your circle praying together. The top of the list gets the beta first; we&rsquo;ll email you when it&rsquo;s your turn, in sha&rsquo; Allah.")}
${p("MuslimProMax", `margin:0;color:${C.muted};`)}
</td></tr>
<tr><td style="padding:20px 8px 0;font-family:${font};font-size:12px;line-height:18px;color:${C.muted};">
You&rsquo;re getting this because this email address was used to join the waitlist at ${e(host)}.
Didn&rsquo;t sign up, or want to be removed? Reply to this email or write to
<a href="mailto:${e(contact)}" style="color:${C.muted};text-decoration:underline;">${e(contact)}</a> and we&rsquo;ll delete your details.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}

export type InviteInput = { firstName?: string | null; ios?: string | null; android?: string | null; contactEmail: string };

/** The "your turn" email with the beta link(s). */
export function renderInvite(input: InviteInput): RenderedEmail {
  const name = greetingName(input.firstName);
  const links = [
    input.ios ? { label: "Get the iPhone beta", url: input.ios } : null,
    input.android ? { label: "Get the Android beta", url: input.android } : null,
  ].filter((x): x is { label: string; url: string } => x !== null);
  const subject = "Your turn: the MuslimProMax beta is ready";
  const footer = `You're getting this because you joined the MuslimProMax waitlist. To be removed, reply or write to ${input.contactEmail}.`;

  const text = [
    `As-salamu alaykum, ${name},`,
    "",
    "It's your turn: you're invited to try MuslimProMax before everyone else.",
    "",
    ...links.flatMap((l) => [`${l.label}:`, l.url, ""]),
    "Reply to this email with anything that's broken or missing. It goes straight to us.",
    "",
    "MuslimProMax",
    "",
    "--",
    footer,
  ].join("\n");

  const e = escapeHtml;
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const p = (s: string) =>
    `<p style="margin:0 0 16px;font-family:${font};font-size:16px;line-height:24px;color:${C.text};">${s}</p>`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(subject)}</title></head>
<body bgcolor="${C.bg}" text="${C.text}" style="margin:0;padding:24px 16px;background:${C.bg};color:${C.text};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;margin:0 auto;">
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:18px;padding:32px 28px;">
${p(`As-salamu alaykum, ${e(name)},`)}
${p("It&rsquo;s your turn: you&rsquo;re invited to try MuslimProMax before everyone else.")}
${links
  .map((l) =>
    p(
      `<a href="${e(l.url)}" style="display:inline-block;padding:13px 22px;background:${C.gold};color:${C.bg};font-weight:700;text-decoration:none;border-radius:12px;">${e(l.label)}</a>`,
    ),
  )
  .join("\n")}
${p("Reply to this email with anything that&rsquo;s broken or missing. It goes straight to us.")}
<p style="margin:0;font-family:${font};font-size:12px;line-height:18px;color:${C.muted};">${e(footer)}</p>
</td></tr>
</table>
</body>
</html>`;
  return { subject, html, text };
}
