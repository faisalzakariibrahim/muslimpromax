import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleInvite } from "@/lib/invite";

type Call = { url: string; body: any; headers: Record<string, string> };

function network(rows: unknown, { claim = 200, resend = [200] as number[] } = {}) {
  const calls: Call[] = [];
  let mails = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, body: JSON.parse(String(init?.body)), headers: init?.headers as Record<string, string> });
      if (url.includes("resend")) return Response.json({}, { status: resend[Math.min(mails++, resend.length - 1)] });
      if (url.endsWith("admin_claim_invites")) return Response.json(claim === 200 ? rows : { message: "not_admin" }, { status: claim });
      return Response.json(1);
    }),
  );
  return calls;
}

const TOKEN = "aaa.bbb.ccc";
const req = (body: unknown, token: string | null = TOKEN) =>
  new Request("https://muslimpromax.app/api/admin/invite", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });
const row = (id: number, platform: string | null = "ios") => ({ id, email: `p${id}@example.test`, first_name: "<b>Sam</b>", platform });

beforeEach(() => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.IOS_INVITE_URL = "https://testflight.apple.com/join/abc";
  delete process.env.ANDROID_INVITE_URL;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("handleInvite", () => {
  it("does nothing without a sign-in or with a bad list", async () => {
    const calls = network([]);
    expect((await handleInvite(req({ ids: [1] }, null))).status).toBe(401);
    for (const ids of [undefined, [], ["1"], [1.5], [-1], Array(51).fill(1)]) {
      expect((await handleInvite(req({ ids }))).status).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  it("marks nobody when it couldn't email them", async () => {
    const calls = network([row(1)]);
    delete process.env.IOS_INVITE_URL;
    expect((await handleInvite(req({ ids: [1] }))).status).toBe(503);
    process.env.IOS_INVITE_URL = "https://testflight.apple.com/join/abc";
    delete process.env.RESEND_API_KEY;
    expect((await handleInvite(req({ ids: [1] }))).status).toBe(503);
    expect(calls).toEqual([]);
  });

  it("asks the database with the caller's own token, and stops when it says no", async () => {
    const calls = network([], { claim: 403 });
    const r = await handleInvite(req({ ids: [1] }));
    expect(r.status).toBe(403);
    expect(calls).toHaveLength(1);
    expect(calls[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].headers.apikey).not.toContain("service");
  });

  it("emails each claimed person, escaping their name, and counts the already invited", async () => {
    const calls = network([row(1)]);
    const r = await handleInvite(req({ ids: [1, 2] }), 0);
    expect(await r.json()).toEqual({ sent: 1, failed: [], already: 1 });
    const mail = calls[1];
    expect(mail.body.to).toEqual(["p1@example.test"]);
    expect(mail.body.html).toContain("https://testflight.apple.com/join/abc");
    expect(mail.body.html).not.toContain("<b>Sam");
    expect(mail.headers["Idempotency-Key"]).toMatch(/^waitlist-invite\/1\//);
  });

  it("releases people it couldn't email: send failed, or no link for their phone", async () => {
    const calls = network([row(1), row(2, "android")], { resend: [500] });
    const r = await (await handleInvite(req({ ids: [1, 2] }), 0)).json();
    expect(r.sent).toBe(0);
    expect(r.failed.map((f: { email: string }) => f.email)).toEqual(["p1@example.test", "p2@example.test"]);
    const undo = calls.find((c) => c.url.endsWith("admin_undo_invites"))!;
    expect(undo.body).toEqual({ p_ids: [1, 2] });
  });
});
