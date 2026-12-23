import fs from "fs";
import path from "path";
import { nameThenAdhan, readWav, toWav } from "../wav";

const tone = (seconds: number, value: number, rate = 22050) => {
  const pcm = new Uint8Array(Math.round(seconds * rate) * 2);
  const v = new DataView(pcm.buffer);
  for (let i = 0; i < pcm.length; i += 2) v.setInt16(i, value, true);
  return toWav(pcm, rate);
};
const at = (wav: Uint8Array, seconds: number) => {
  const { pcm, rate } = readWav(wav)!;
  return new DataView(pcm.buffer, pcm.byteOffset).getInt16(Math.round(seconds * rate) * 2, true);
};
const length = (wav: Uint8Array) => readWav(wav)!.pcm.length / 2 / readWav(wav)!.rate;

it("says the name, pauses, then plays the adhan", () => {
  const w = nameThenAdhan(tone(3, 1000), tone(29.5, 5000));
  expect(at(w, 1)).toBe(1000);
  expect(at(w, 3.2)).toBe(0);
  expect(at(w, 6)).toBe(5000);
});
it("stays under the 30 seconds an iPhone allows, and fades out", () => {
  const w = nameThenAdhan(tone(5, 1000), tone(29.5, 5000));
  expect(length(w)).toBeLessThanOrEqual(29.5);
  expect(length(w)).toBeGreaterThan(29);
  expect(Math.abs(at(w, length(w) - 0.01))).toBeLessThan(200);
});
it("keeps just the name when the adhan can't be joined on", () => {
  const name = tone(3, 1000);
  expect(nameThenAdhan(name, tone(5, 1, 44100))).toBe(name);
  expect(nameThenAdhan(name, new Uint8Array(10))).toBe(name);
});
it.each(["adhan_qatami.wav", "adhan_imadi.wav", "adhan_alafasy_fajr.wav"])("can read the real %s", (f) => {
  const w = readWav(new Uint8Array(fs.readFileSync(path.join(__dirname, "../../../../assets/sounds", f))))!;
  expect(w.rate).toBe(22050);
  expect(w.pcm.length / 2 / w.rate).toBeCloseTo(29.5, 1);
});
