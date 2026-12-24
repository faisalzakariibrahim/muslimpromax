import { startedSince, opensMoment } from "../moment";

const t = (h: number, m = 0, s = 0) => new Date(2026, 11, 23, h, m, s);
const times = { fajr: t(5, 55), dhuhr: t(12), asr: t(14, 15), maghrib: t(16, 33), isha: t(18) };

it("notices the prayer that has just started, once", () => {
  expect(startedSince(times, t(11, 59, 58), t(12, 0, 3))).toBe("dhuhr");
  expect(startedSince(times, t(12, 0, 3), t(12, 0, 8))).toBeNull();
});
it("stays quiet when the app wakes long after a prayer began", () => {
  expect(startedSince(times, t(10), t(12, 30))).toBeNull();
  expect(startedSince(times, t(10), t(12, 1))).toBe("dhuhr");
});
const on = { enabled: true, paused: false, alertSound: "voice" as const, section: "(tabs)", signedIn: true };
it("opens the prayer page for voice and adhan", () => {
  expect(opensMoment(on)).toBe(true);
  expect(opensMoment({ ...on, alertSound: "adhan" })).toBe(true);
});
it("doesn't interrupt a photo, sign-in or setup, and respects off, pause and chime", () => {
  for (const section of ["verify", "auth", "onboarding", "prayer-time", "delete-account"]) expect(opensMoment({ ...on, section })).toBe(false);
  expect(opensMoment({ ...on, enabled: false })).toBe(false);
  expect(opensMoment({ ...on, paused: true })).toBe(false);
  expect(opensMoment({ ...on, alertSound: "chime" })).toBe(false);
  expect(opensMoment({ ...on, signedIn: false })).toBe(false);
});
