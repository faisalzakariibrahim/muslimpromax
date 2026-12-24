// Proves to the browser push services (Apple, Google, Mozilla, Microsoft) that
// a push comes from us. Web Crypto only, so it runs in Deno and in the tests.
export type Keys = { publicKey: string; privateJwk: JsonWebKey };

const b64 = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const text = (s: string) => new TextEncoder().encode(s);
const EC = { name: "ECDSA", namedCurve: "P-256" };

export async function newKeys(): Promise<Keys> {
  const pair = (await crypto.subtle.generateKey(EC, true, ["sign", "verify"])) as CryptoKeyPair;
  return {
    publicKey: b64(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))),
    privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey),
  };
}

export async function pushHeaders(endpoint: string, keys: Keys, now = Date.now()): Promise<Record<string, string>> {
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: "https://muslimpromax.app" };
  const body = `${b64(text(JSON.stringify({ typ: "JWT", alg: "ES256" })))}.${b64(text(JSON.stringify(claims)))}`;
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, EC, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text(body)));
  return {
    Authorization: `vapid t=${body}.${b64(sig)}, k=${keys.publicKey}`,
    TTL: "900", // A prayer alert is no use long after the prayer began.
    Urgency: "high",
  };
}
