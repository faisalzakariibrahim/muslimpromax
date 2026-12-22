import { ALADHAN_METHOD, parseTimings, compareTimes, prayerTimesWithFallback } from "../aladhan";
import { METHOD_LABEL, DEFAULT_CONFIG } from "../prayerTimes";

describe("aladhan", () => {
  it("maps every supported method", () => {
    for (const m of Object.keys(METHOD_LABEL)) expect(ALADHAN_METHOD[m as keyof typeof ALADHAN_METHOD]).toBeGreaterThan(0);
  });
  it("parses timings, ignoring zone suffixes", () => {
    const t = parseTimings({ Fajr: "05:51 (EST)", Dhuhr: "11:52", Asr: "14:12", Maghrib: "16:30", Isha: "17:52" }, new Date(2026, 11, 16));
    expect(t.fajr.getHours()).toBe(5);
    expect(t.fajr.getMinutes()).toBe(51);
    expect(t.isha.getDate()).toBe(16);
  });
  it("rejects incomplete responses", () => {
    expect(() => parseTimings({ Fajr: "05:51" }, new Date())).toThrow();
  });
  it("compares two timetables in minutes", () => {
    const d = new Date(2026, 11, 16);
    const a = parseTimings({ Fajr: "05:51", Dhuhr: "11:52", Asr: "14:12", Maghrib: "16:30", Isha: "17:52" }, d);
    const b = parseTimings({ Fajr: "05:50", Dhuhr: "11:52", Asr: "14:15", Maghrib: "16:30", Isha: "17:52" }, d);
    expect(compareTimes(a, b)).toEqual({ fajr: 1, dhuhr: 0, asr: -3, maghrib: 0, isha: 0 });
  });
  it("uses the device calculation when it works (no network)", async () => {
    const r = await prayerTimesWithFallback(40.7128, -74.006, new Date(2026, 11, 16, 12), DEFAULT_CONFIG);
    expect(r?.source).toBe("device");
  });
});
