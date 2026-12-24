import { webcrypto } from "crypto";
import { newKeys, pushHeaders } from "../../../../supabase/functions/prayer-push/vapid";
import { greeting, joinPcm, shared, cleanName } from "../../../../supabase/functions/prayer-voice/lines";

const from64 = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));

it("signs each push so the browser's push service accepts it", async () => {
  const keys = await newKeys();
  expect(from64(keys.publicKey)).toHaveLength(65);
  const h = await pushHeaders("https://web.push.apple.com/abc", keys, 1_800_000_000_000);
  const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h.Authorization)!;
  expect(k).toBe(keys.publicKey);
  const [head, body, sig] = token.split(".");
  expect(JSON.parse(Buffer.from(body, "base64url").toString())).toEqual({ aud: "https://web.push.apple.com", exp: 1_800_000_000 + 12 * 3600, sub: "https://muslimpromax.app" });
  const key = await webcrypto.subtle.importKey("raw", from64(k), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  expect(await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, from64(sig), Buffer.from(`${head}.${body}`))).toBe(true);
  expect(h.Urgency).toBe("high");
  expect(Number(h.TTL)).toBeGreaterThan(0);
});

it("greets each person by their own name, or without one", () => {
  expect(greeting(cleanName("Faisal"))).toBe("As-salamu alaykum, Faisal.");
  expect(greeting(cleanName("  Maryam <3 "))).toBe("As-salamu alaykum, Maryam.");
  expect(greeting(cleanName("محمد"))).toBe("As-salamu alaykum, محمد.");
  expect(greeting(cleanName(""))).toBe("As-salamu alaykum.");
  expect(greeting(cleanName(null))).toBe("As-salamu alaykum.");
});
it("keeps names out of the shared recordings", () => {
  expect(shared("dhuhr")).toBe("It's time for Dhuhr. Your prayer is waiting.");
});
it("joins the greeting and the shared line with a short pause", () => {
  const out = joinPcm([new Uint8Array([1, 1]), new Uint8Array([2, 2])], 0.001, 2000);
  expect([...out]).toEqual([1, 1, 0, 0, 0, 0, 2, 2]);
});
