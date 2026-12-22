import { arcPoint, arcDots, sunT, countdown, clockTime, rowState, dayLabel, VIDEO_TINT } from "../skin";
import { PRAYERS, type PrayerName } from "../prayerTimes";

const at = (h: number, m: number) => {
  const d = new Date(2026, 11, 1, 0, 0, 0, 0);
  d.setHours(h, m);
  return d;
};

// The prototype's reference day (Dec 1): 5:52, 12:04, 2:31, 4:38, 6:02.
const TIMES: Record<PrayerName, Date> = {
  fajr: at(5, 52),
  dhuhr: at(12, 4),
  asr: at(14, 31),
  maghrib: at(16, 38),
  isha: at(18, 2),
};

describe("day arc", () => {
  it("matches the prototype's hand-placed dot coordinates", () => {
    const dots = Object.fromEntries(arcDots().map((d) => [d.name, d]));
    expect(dots.fajr.x).toBeCloseTo(44.8, 1);
    expect(dots.fajr.y).toBeCloseTo(73.8, 1);
    expect(dots.dhuhr.x).toBeCloseTo(128.5, 1);
    expect(dots.dhuhr.y).toBeCloseTo(39.9, 1);
    expect(dots.isha.x).toBeCloseTo(305.2, 1);
  });

  it("starts and ends on the baseline", () => {
    expect(arcPoint(0)).toEqual({ x: 20, y: 90 });
    expect(arcPoint(1)).toEqual({ x: 330, y: 90 });
  });
});

describe("sunT", () => {
  it("sits exactly on a prayer dot at prayer time", () => {
    expect(sunT(TIMES, TIMES.dhuhr)).toBeCloseTo(0.35, 5);
    expect(sunT(TIMES, TIMES.asr)).toBeCloseTo(0.55, 5);
  });

  it("interpolates between prayers", () => {
    const mid = new Date((TIMES.dhuhr.getTime() + TIMES.asr.getTime()) / 2);
    expect(sunT(TIMES, mid)).toBeCloseTo(0.45, 5);
  });

  it("stays left before Fajr and right after Isha", () => {
    const early = sunT(TIMES, at(1, 0));
    expect(early).toBeGreaterThanOrEqual(0.02);
    expect(early).toBeLessThan(0.08);
    const late = sunT(TIMES, at(23, 59));
    expect(late).toBeGreaterThan(0.92);
    expect(late).toBeLessThanOrEqual(0.98);
  });

  it("only moves forward through the day", () => {
    let prev = -1;
    for (let m = 0; m < 24 * 60; m += 7) {
      const t = sunT(TIMES, at(Math.floor(m / 60), m % 60));
      expect(t).toBeGreaterThanOrEqual(prev);
      prev = t;
    }
  });
});

describe("formatting", () => {
  it("formats countdowns", () => {
    expect(countdown(65)).toBe("1:05");
    expect(countdown(3725)).toBe("1:02:05");
    expect(countdown(-4)).toBe("0:00");
  });

  it("formats clock times", () => {
    expect(clockTime(at(5, 52))).toBe("5:52 AM");
    expect(clockTime(at(0, 5))).toBe("12:05 AM");
    expect(clockTime(at(12, 4), false)).toBe("12:04");
  });

  it("formats the day label", () => {
    expect(dayLabel(at(9, 0))).toBe("Tuesday, Dec 1");
  });
});

describe("rowState", () => {
  it("shows the prototype's states", () => {
    expect(rowState({ status: "on_time", verified: true, started: true, isNext: false }).label).toBe("Verified");
    expect(rowState({ status: "on_time", started: true, isNext: false }).label).toBe("On time");
    expect(rowState({ status: "late", started: true, isNext: false }).label).toBe("Late");
    expect(rowState({ started: true, isNext: false }).label).toBe("Tap to log");
    expect(rowState({ started: false, isNext: true }).label).toBe("Up next");
    expect(rowState({ started: true, isNext: false, paused: true }).label).toBe("Paused");
    expect(rowState({ started: false, isNext: false }).label).toBe("");
  });
});

describe("video tint", () => {
  const lum = (rgb: number[]) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const rgba = (c: string) => c.match(/[\d.]+/g)!.map(Number);

  test("white text stays readable over the brightest sky in the Kaaba video, at every prayer", () => {
    const sky = [156, 195, 230];
    for (const p of PRAYERS) {
      for (const { color } of VIDEO_TINT[p]) {
        const [r, g, b, a] = rgba(color);
        const seen = [r, g, b].map((v, i) => v * a + sky[i] * (1 - a));
        expect({ p, color, ok: 1.05 / (lum(seen) + 0.05) >= 4.5 }).toEqual({ p, color, ok: true });
      }
    }
  });

  test("each prayer has its own look and ends in the app background", () => {
    expect(new Set(PRAYERS.map((p) => VIDEO_TINT[p][1].color)).size).toBe(PRAYERS.length);
    for (const p of PRAYERS) expect(VIDEO_TINT[p].at(-1)).toEqual({ offset: 1, color: "rgba(3,19,15,1)" });
  });
});
