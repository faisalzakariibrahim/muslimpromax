// The words of the spoken alerts. The greeting is made for each person; the
// second half is the same for everyone, so it is recorded once and reused.
export const PRAYERS = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" } as const;
export type Prayer = keyof typeof PRAYERS;

/** Letters, spaces, hyphens and apostrophes only; at most 24 characters. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\s'\-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}

export const greeting = (name: string) => (name ? `As-salamu alaykum, ${name}.` : "As-salamu alaykum.");
export const shared = (p: Prayer) => `It's time for ${PRAYERS[p]}. Your prayer is waiting.`;

/** 16-bit mono recordings one after another, with a pause between. */
export function joinPcm(parts: Uint8Array[], pause: number, rate: number): Uint8Array {
  const gap = Math.round(pause * rate) * 2;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, gap * (parts.length - 1)));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length + gap;
  }
  return out;
}
