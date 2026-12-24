/** Joins the spoken greeting and the adhan into one alert sound (16-bit mono WAV). */
const MAX_SECONDS = 29.5; // iOS drops back to the default sound at 30 s.
const PAUSE = 0.7;
const FADE = 1.5;

export function readWav(b: Uint8Array): { rate: number; pcm: Uint8Array } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (b.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let rate = 0;
  for (let o = 12; o + 8 <= b.length; ) {
    const size = v.getUint32(o + 4, true);
    if (tag(o) === "fmt ") {
      if (v.getUint16(o + 8, true) !== 1 || v.getUint16(o + 10, true) !== 1 || v.getUint16(o + 22, true) !== 16) return null;
      rate = v.getUint32(o + 12, true);
    }
    if (tag(o) === "data") return rate ? { rate, pcm: b.subarray(o + 8, Math.min(b.length, o + 8 + size)) } : null;
    o += 8 + size + (size % 2);
  }
  return null;
}

export function toWav(pcm: Uint8Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

/** The greeting, a short pause, then as much of the adhan as fits, fading out. */
export function nameThenAdhan(name: Uint8Array, adhan: Uint8Array): Uint8Array {
  const a = readWav(name);
  const b = readWav(adhan);
  if (!a || !b || a.rate !== b.rate) return name;
  const samples = (s: number) => Math.floor(s * a.rate) * 2;
  const start = a.pcm.length + samples(PAUSE);
  const room = Math.min(b.pcm.length & ~1, samples(MAX_SECONDS) - start);
  if (room <= samples(FADE)) return name;
  const pcm = new Uint8Array(start + room);
  pcm.set(a.pcm);
  pcm.set(b.pcm.subarray(0, room), start);
  const v = new DataView(pcm.buffer);
  const fade = samples(FADE);
  for (let o = pcm.length - fade; o < pcm.length; o += 2) v.setInt16(o, Math.round((v.getInt16(o, true) * (pcm.length - o)) / fade), true);
  return toWav(pcm, a.rate);
}
