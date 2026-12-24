/** Mirrors modules/screen-time/android/src/test/.../BlockRulesTest.kt. */
import { activeWindow, ALWAYS_EXEMPT, DAY_MS, decide, FocusState, minutesLeft } from "../blockRules";

const min = 60_000;
const t0 = 1_800_000_000_000;
const dhuhr = { name: "dhuhr", start: t0, end: t0 + 25 * min };
const asr = { name: "asr", start: t0 + 200 * min, end: t0 + 225 * min };
const armed: FocusState = {
  windows: [dhuhr, asr],
  blocked: new Set(["com.insta"]),
  armed: true,
  brick: false,
  honor: true,
  unlockedUntil: 0,
};
const own = new Set(["com.flicktek.muslimpromax"]);
const launchable = new Set(["com.insta", "com.game"]);
const d = (pkg: string, s: FocusState, now: number) => decide(pkg, s, own, launchable, now);

describe("Android block rules", () => {
  it("blocks a chosen app inside a prayer window", () => {
    const r = d("com.insta", armed, t0 + 5 * min);
    expect(r.blocked).toBe(true);
    expect(r.window?.name).toBe("dhuhr");
  });

  it("allows outside windows, unchosen apps, and when not armed", () => {
    expect(d("com.insta", armed, t0 + 30 * min).blocked).toBe(false);
    expect(d("com.game", armed, t0 + 5 * min).blocked).toBe(false);
    expect(d("com.insta", { ...armed, armed: false }, t0 + 5 * min).blocked).toBe(false);
  });

  it("never blocks the app itself, settings, phone or messages, even in Brick Mode", () => {
    const s = { ...armed, brick: true, blocked: new Set(["com.android.settings", "com.flicktek.muslimpromax", "com.google.android.dialer"]) };
    for (const pkg of ["com.android.settings", "com.flicktek.muslimpromax", "com.google.android.dialer", "com.google.android.apps.messaging", "com.android.systemui"]) {
      expect(d(pkg, s, t0 + 5 * min).blocked).toBe(false);
    }
    expect(ALWAYS_EXEMPT.has("com.android.emergency")).toBe(true);
  });

  it("an 'I prayed' unlock lasts until the window ends", () => {
    const s = { ...armed, unlockedUntil: dhuhr.end };
    expect(d("com.insta", s, t0 + 5 * min).blocked).toBe(false);
    expect(d("com.insta", s, asr.start + min).blocked).toBe(true);
  });

  it("Brick Mode pauses launchable apps at any time, not background packages", () => {
    const s = { ...armed, armed: false, brick: true };
    expect(d("com.game", s, t0 - DAY_MS)).toEqual({ blocked: true, brick: true });
    expect(d("com.background.only", s, t0).blocked).toBe(false);
  });

  it("repeats a run-out schedule daily, like iOS, until re-armed", () => {
    const nextDay = t0 + DAY_MS + 10 * min;
    expect(activeWindow([dhuhr, asr], nextDay)).toEqual({ name: "dhuhr", start: t0 + DAY_MS, end: dhuhr.end + DAY_MS });
    expect(activeWindow([dhuhr, asr], nextDay + 60 * min)).toBeNull();
    expect(activeWindow([], t0)).toBeNull();
  });

  it("ignores broken windows", () => {
    expect(activeWindow([{ name: "x", start: t0, end: t0 }], t0)).toBeNull();
    expect(activeWindow([{ name: "x", start: t0, end: t0 + DAY_MS }], t0 + 1)).toBeNull();
  });

  it("rounds minutes left up", () => {
    expect(minutesLeft(dhuhr, t0)).toBe(25);
    expect(minutesLeft(dhuhr, dhuhr.end - 1)).toBe(1);
    expect(minutesLeft(dhuhr, dhuhr.end)).toBe(0);
  });
});
