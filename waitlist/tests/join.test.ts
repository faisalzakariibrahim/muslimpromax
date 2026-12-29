import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientIp, handleJoin, hashIp, resetWarnings, sendConfirmation } from "@/lib/join";

type Call = { url: string; body: any; headers: Record<string, string> };

/** Fake Supabase + Resend. `rpc` maps function name -> [status, json]. */
function fakeNetwork(rpc: Record<string, [number, unknown] | ((body: any) => [number, unknown])>, resend: [number, unknown] = [200, { id: "e1" }]) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    let status: number, json: unknown;
    if (url === "https://api.resend.com/emails") [status, json] = resend;
    else {
      const fn = url.split("/rpc/")[1];
      const r = rpc[fn];
      if (!r) throw new Error(`unexpected call ${url}`);
      [status, json] = typeof r === "function" ? r(body) : r;
    }
    return new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  const fns = () => calls.map((c) => (c.url.includes("/rpc/") ? c.url.split("/rpc/")[1] : "resend"));
  return { calls, fns };
}

const joinRow = (already: boolean) => [200, [{ code: "AB12CD34", position: 7, referrals: 0, total: 40, already_joined: already }]] as [number, unknown];

function req(body: unknown, ip = "203.0.113.9") {
  return new Request("https://muslimpromax.app/api/join", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-real-ip": ip, "x-forwarded-for": `${ip}, 10.0.0.1` },
    body: JSON.stringify(body),
  });
}

/** Collects deferred work so tests can run it after the response, like `after`. */
function deferrer() {
  const tasks: Array<() => Promise<void>> = [];
  return { defer: (t: () => Promise<void>) => void tasks.push(t), run: () => Promise.all(tasks.map((t) => t())), tasks };
}

const ENV = ["RESEND_API_KEY", "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SITE_URL", "CONTACT_EMAIL", "IP_HASH_SECRET"];

beforeEach(() => {
  for (const k of ENV) delete process.env[k];
  resetWarnings();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const configure = () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service_test";
};

describe("handleJoin without the service key", () => {
  it("refuses politely and calls nothing (lookups are server-only)", async () => {
    const net = fakeNetwork({});
    const d = deferrer();
    const r = await handleJoin(req({ email: "a@b.co", firstName: "Sara" }), d.defer);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toMatch(/isn't open yet/);
    await d.run();
    expect(net.fns()).toEqual([]);
  });

  it("still refuses when only the Resend key is set", async () => {
    process.env.RESEND_API_KEY = "re_test";
    const net = fakeNetwork({});
    const r = await handleJoin(req({ email: "a@b.co" }), deferrer().defer);
    expect(r.status).toBe(503);
    expect(net.fns()).toEqual([]);
  });

  it("signs people up without emails when only the service key is set", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service_test";
    const net = fakeNetwork({ waitlist_ip_allowed: [200, true], join_waitlist: joinRow(false) });
    const d = deferrer();
    const r = await handleJoin(req({ email: "a@b.co" }), d.defer);
    expect(await r.json()).toEqual({ code: "AB12CD34" });
    await d.run();
    expect(net.fns()).toEqual(["waitlist_ip_allowed", "join_waitlist"]);
    expect(net.calls[1].headers.Authorization).toBe("Bearer service_test");
  });
});

describe("handleJoin with everything configured", () => {
  beforeEach(configure);

  it("sends one email after a new sign-up, after the response", async () => {
    const net = fakeNetwork({
      waitlist_ip_allowed: [200, true],
      join_waitlist: joinRow(false),
      mark_waitlist_confirmation_sent: [200, true],
    });
    const d = deferrer();
    const r = await handleJoin(req({ email: "a@b.co", firstName: "<b>Omar</b>" }), d.defer);
    expect(r.status).toBe(200);
    // Nothing about email has happened yet: it runs after the response.
    expect(net.fns()).toEqual(["waitlist_ip_allowed", "join_waitlist"]);
    await d.run();
    expect(net.fns()).toEqual(["waitlist_ip_allowed", "join_waitlist", "mark_waitlist_confirmation_sent", "resend"]);

    const ip = net.calls[0];
    expect(ip.headers.Authorization).toBe("Bearer service_test");
    expect(ip.body.p_ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(ip.body.p_ip_hash).toBe(hashIp("203.0.113.9", "service_test"));
    expect(JSON.stringify(ip.body)).not.toContain("203.0.113.9");
    expect(ip.body).toMatchObject({ p_limit: 5, p_window_seconds: 600 });

    expect(net.calls[2].body).toEqual({ p_code: "AB12CD34" });
    const mail = net.calls[3];
    expect(mail.headers.Authorization).toBe("Bearer re_test");
    expect(mail.headers["Idempotency-Key"]).toBe("waitlist-confirmation/AB12CD34");
    expect(mail.body.from).toBe("MuslimProMax <hello@mail.muslimpromax.app>");
    expect(mail.body.to).toEqual(["a@b.co"]);
    expect(mail.body.html).toContain("&lt;b&gt;Omar&lt;/b&gt;");
    expect(mail.body.html).not.toContain("<b>Omar");
    expect(mail.body.text).toContain("https://muslimpromax.app/?ref=AB12CD34");
  });

  it("never returns the code of an email already on the list; emails them their link instead", async () => {
    const net = fakeNetwork({
      waitlist_ip_allowed: [200, true],
      join_waitlist: joinRow(true),
      mark_waitlist_link_resent: [200, true],
    });
    const d = deferrer();
    const r = await handleJoin(req({ email: "a@b.co" }), d.defer);
    const body = await r.json();
    expect(body).toEqual({ already: true, emailed: true });
    expect(JSON.stringify(body)).not.toContain("AB12CD34");
    await d.run();
    expect(net.fns()).toEqual(["waitlist_ip_allowed", "join_waitlist", "mark_waitlist_link_resent", "resend"]);
    const mail = net.calls[3];
    expect(mail.body.to).toEqual(["a@b.co"]);
    expect(mail.body.subject).toBe("Your MuslimProMax waitlist link");
    expect(mail.body.text).toContain("https://muslimpromax.app/w/AB12CD34");
    expect(mail.headers["Idempotency-Key"]).toMatch(/^waitlist-link\/AB12CD34\/\d{4}-\d{2}-\d{2}$/);
  });

  it("sends the reminder at most once a day (claim refused means no email)", async () => {
    const net = fakeNetwork({
      waitlist_ip_allowed: [200, true],
      join_waitlist: joinRow(true),
      mark_waitlist_link_resent: [200, false],
    });
    const d = deferrer();
    await handleJoin(req({ email: "a@b.co" }), d.defer);
    await d.run();
    expect(net.fns()).toEqual(["waitlist_ip_allowed", "join_waitlist", "mark_waitlist_link_resent"]);
  });

  it("returns a friendly 429 when the IP is over the limit, without joining", async () => {
    const net = fakeNetwork({ waitlist_ip_allowed: [200, false] });
    const r = await handleJoin(req({ email: "a@b.co" }), deferrer().defer);
    expect(r.status).toBe(429);
    expect((await r.json()).error).toMatch(/wait a few minutes/);
    expect(net.fns()).toEqual(["waitlist_ip_allowed"]);
  });

  it("lets the sign-up through if the IP check itself fails", async () => {
    const net = fakeNetwork({ waitlist_ip_allowed: [500, { message: "boom" }], join_waitlist: joinRow(true) });
    const r = await handleJoin(req({ email: "a@b.co" }), deferrer().defer);
    expect(r.status).toBe(200);
    expect(net.fns()).toEqual(["waitlist_ip_allowed", "join_waitlist"]);
  });

  it("honeypot submissions touch nothing", async () => {
    const net = fakeNetwork({});
    const r = await handleJoin(req({ email: "a@b.co", website: "spam.example" }), deferrer().defer);
    expect(await r.json()).toEqual({ ok: true });
    expect(net.calls).toHaveLength(0);
  });

  it("a failed sign-up sends nothing and says so", async () => {
    const net = fakeNetwork({ waitlist_ip_allowed: [200, true], join_waitlist: [400, { message: "invalid_email" }] });
    const d = deferrer();
    const r = await handleJoin(req({ email: "nope" }), d.defer);
    expect(r.status).toBe(400);
    expect(d.tasks).toHaveLength(0);
    expect(net.fns()).toEqual(["waitlist_ip_allowed", "join_waitlist"]);
  });
});

describe("sendConfirmation", () => {
  beforeEach(configure);
  const job = { email: "a@b.co", firstName: "", code: "AB12CD34", position: 1, total: 1 };

  it("doesn't send if the email was already claimed", async () => {
    const net = fakeNetwork({ mark_waitlist_confirmation_sent: [200, false] });
    expect(await sendConfirmation(job)).toBe("skipped");
    expect(net.fns()).toEqual(["mark_waitlist_confirmation_sent"]);
  });

  it("releases the claim when Resend fails, and never throws", async () => {
    const net = fakeNetwork({ mark_waitlist_confirmation_sent: (b) => [200, !b.p_undo] }, [422, { message: "bad" }]);
    expect(await sendConfirmation(job)).toBe("failed");
    expect(net.fns()).toEqual(["mark_waitlist_confirmation_sent", "resend", "mark_waitlist_confirmation_sent"]);
    expect(net.calls[2].body).toEqual({ p_code: "AB12CD34", p_undo: true });
  });

  it("survives a network error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect(await sendConfirmation(job)).toBe("failed");
  });

  it("uses NEXT_PUBLIC_SITE_URL and CONTACT_EMAIL when set", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://staging.example.org/";
    process.env.CONTACT_EMAIL = "team@example.org";
    const net = fakeNetwork({ mark_waitlist_confirmation_sent: [200, true] });
    expect(await sendConfirmation(job)).toBe("sent");
    const mail = net.calls[1].body;
    expect(mail.text).toContain("https://staging.example.org/w/AB12CD34");
    expect(mail.reply_to).toBe("team@example.org");
    expect(mail.text).toContain("team@example.org");
  });
});

describe("clientIp", () => {
  const ip = (headers: Record<string, string>) => clientIp(new Request("https://muslimpromax.app/", { headers }));
  it("trusts x-real-ip over anything the client put in x-forwarded-for", () => {
    expect(ip({ "x-real-ip": "198.51.100.1", "x-forwarded-for": "203.0.113.77" })).toBe("198.51.100.1");
  });
  it("falls back to the last x-forwarded-for entry, not the forgeable first one", () => {
    expect(ip({ "x-forwarded-for": "203.0.113.77, 198.51.100.1" })).toBe("198.51.100.1");
    expect(ip({})).toBeNull();
  });
});
