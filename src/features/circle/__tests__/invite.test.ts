const store = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
  },
}));

import {
  clearPendingInvite,
  emailUrl,
  inviteLink,
  inviteMessage,
  parseInviteCode,
  savePendingInvite,
  smsUrl,
  takePendingInvite,
  whatsappUrl,
} from "../invite";

beforeEach(() => store.clear());

describe("parseInviteCode", () => {
  it("accepts a typed code in any case, with stray spaces", () => {
    expect(parseInviteCode(" 1bd3f0 ")).toBe("1BD3F0");
    expect(parseInviteCode("1BD 3F0")).toBe("1BD3F0");
  });

  it("finds the code in a pasted invite link", () => {
    expect(parseInviteCode("https://example.com/join/1bd3f0?x=1")).toBe("1BD3F0");
  });

  it("finds the code in a whole pasted invite message", () => {
    expect(parseInviteCode(inviteMessage("Family", "1BD3F0"))).toBe("1BD3F0");
  });

  it("finds the code in the older message that had no link", () => {
    expect(parseInviteCode('Join my Prayer Circle "Brothers" on MuslimProMax. Invite code: 1BD3F0')).toBe("1BD3F0");
  });

  it("accepts the 10-character codes the server now makes", () => {
    expect(parseInviteCode("q9j3au3hye")).toBe("Q9J3AU3HYE");
    expect(parseInviteCode("https://example.com/join/Q9J3AU3HYE")).toBe("Q9J3AU3HYE");
    expect(parseInviteCode(inviteMessage("Family", "Q9J3AU3HYE"))).toBe("Q9J3AU3HYE");
  });

  it("rejects anything that is not a 6- or 10-character code", () => {
    expect(parseInviteCode("")).toBeNull();
    expect(parseInviteCode("12345")).toBeNull();
    expect(parseInviteCode("1234567")).toBeNull();
    expect(parseInviteCode("123456789")).toBeNull();
    expect(parseInviteCode("12345678901")).toBeNull();
    expect(parseInviteCode("https://example.com/join/12345678901")).toBeNull();
    expect(parseInviteCode("../../x")).toBeNull();
    expect(parseInviteCode(undefined)).toBeNull();
  });
});

describe("invite message", () => {
  it("carries the circle name, the link and the code", () => {
    const m = inviteMessage("Brothers", "1BD3F0");
    expect(m).toContain("Brothers");
    expect(m).toContain(inviteLink("1BD3F0"));
    expect(m).toMatch(/code[^\n]*1BD3F0/i);
  });

  it("links to the join page on the website", () => {
    expect(inviteLink("1BD3F0")).toMatch(/^https:\/\/[^/]+\/join\/1BD3F0$/);
  });
});

describe("app links", () => {
  const text = 'Join "Mum & Dad" #1?\nhttps://example.com/join/1BD3F0';

  it("keeps the full message intact for WhatsApp", () => {
    expect(new URL(whatsappUrl(text)).searchParams.get("text")).toBe(text);
  });

  it("keeps the full message intact for a text message", () => {
    expect(smsUrl(text).startsWith("sms:")).toBe(true);
    expect(new URLSearchParams(smsUrl(text).split("?")[1]).get("body")).toBe(text);
  });

  it("keeps the subject and message intact for email", () => {
    const url = emailUrl("Mum & Dad", text);
    expect(url.startsWith("mailto:?")).toBe(true);
    // Mail apps show "+" literally, so spaces must be %20.
    expect(url).not.toContain("+");
    const q = new URLSearchParams(url.split("?").slice(1).join("?"));
    expect(q.get("subject")).toBe("Mum & Dad");
    expect(q.get("body")).toBe(text);
  });
});

describe("pending invite", () => {
  it("survives sign-up, then is handed over once", async () => {
    await savePendingInvite("1BD3F0", 1000);
    expect(await takePendingInvite(2000)).toBe("1BD3F0");
    expect(await takePendingInvite(2000)).toBeNull();
  });

  it("is dropped after a week", async () => {
    await savePendingInvite("1BD3F0", 0);
    expect(await takePendingInvite(8 * 24 * 3600 * 1000)).toBeNull();
  });

  it("can be declined", async () => {
    await savePendingInvite("1BD3F0", 0);
    await clearPendingInvite();
    expect(await takePendingInvite(1)).toBeNull();
  });

  it("ignores damaged storage", async () => {
    await savePendingInvite("1BD3F0", 0);
    for (const k of store.keys()) store.set(k, "{oops");
    expect(await takePendingInvite(1)).toBeNull();
  });
});
