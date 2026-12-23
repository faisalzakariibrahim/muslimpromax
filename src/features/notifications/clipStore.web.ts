/** Spoken greetings on the website, kept in this browser only. */
const CACHE = "mpm-voice";
const key = (name: string) => `/__voice/${name}`;
const open = () => caches.open(CACHE);
const urls = new Map<string, string>();

export const clipsSupported = () => typeof caches !== "undefined";

export async function hasClip(name: string): Promise<boolean> {
  return clipsSupported() && !!(await (await open()).match(key(name)));
}

export async function clipUri(name: string): Promise<string | null> {
  const known = urls.get(name);
  if (known) return known;
  const hit = clipsSupported() ? await (await open()).match(key(name)) : undefined;
  if (!hit) return null;
  const url = URL.createObjectURL(await hit.blob());
  urls.set(name, url);
  return url;
}

export async function saveClip(name: string, base64: string): Promise<void> {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  await (await open()).put(key(name), new Response(bytes, { headers: { "Content-Type": "audio/wav" } }));
}

export async function pruneClips(keep: string[] = []): Promise<void> {
  if (!clipsSupported()) return;
  const c = await open();
  for (const r of await c.keys()) {
    const name = new URL(r.url).pathname.split("/").pop()!;
    if (keep.includes(name)) continue;
    await c.delete(r);
    const url = urls.get(name);
    if (url) URL.revokeObjectURL(url);
    urls.delete(name);
  }
}

/** Websites can't choose a notification's sound, so there is nothing to build. */
export async function mixClip(_from: string, _bundled: string, _to: string, _mix: (a: Uint8Array, b: Uint8Array) => Uint8Array): Promise<void> {}
