import { arcPoint, arcDots, sunT, countdown, countdownSpoken, clockTime, rowState, dayLabel, SKY, TONES, tonePrayer } from "../skin";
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
    expect(countdown(65)).toBe("1m 05s");
    expect(countdown(1380)).toBe("23m 00s");
    expect(countdown(3725)).toBe("1h 02m");
    expect(countdown(45)).toBe("45s");
    expect(countdown(-4)).toBe("0s");
    expect(countdownSpoken(3725)).toBe("1 hour 2 minutes");
    expect(countdownSpoken(3600)).toBe("1 hour");
    expect(countdownSpoken(61)).toBe("1 minute");
    expect(countdownSpoken(9)).toBe("9 seconds");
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

describe("prayer tones", () => {
  type RGB = number[];
  const rgba = (c: string): RGB =>
    c[0] === "#" ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(1) : c.match(/[\d.]+/g)!.map(Number);
  const over = (under: RGB, c: string): RGB => {
    const [r, g, b, a = 1] = rgba(c);
    return [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  };
  const lum = (rgb: RGB) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: RGB, b: RGB) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const WHITE = "#F5F7FF";
  const DIM = "rgba(245,247,255,0.72)";
  const GOLD = "#F4CD7E";
  const INK = "#070A12";
  const SKY_BLUE = [156, 195, 230]; // the brightest sky in the video
  const reads = (text: string, bg: RGB) => contrast(over(bg, text), bg);

  test.each(PRAYERS)("%s: text on the open background is readable", (p) => {
    for (const { color } of TONES[p].video) expect(reads(WHITE, over(SKY_BLUE, color))).toBeGreaterThanOrEqual(4.5);
    for (const { color } of TONES[p].still) {
      const bg = over(SKY_BLUE, color);
      for (const t of [WHITE, DIM, GOLD]) expect(reads(t, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test.each(PRAYERS)("%s: white, dim and gold text are readable on frosted glass", (p) => {
    const { video, still, card, bar } = TONES[p];
    for (const { color } of [...video, ...still])
      for (const glass of [...card, ...bar])
        for (const t of [WHITE, DIM, GOLD]) expect(reads(t, over(over(SKY_BLUE, color), glass))).toBeGreaterThanOrEqual(4.5);
  });

  test.each(PRAYERS)("%s: glass is see-through and buttons are readable", (p) => {
    const { card, accent, still } = TONES[p];
    for (const c of card) expect(rgba(c)[3]).toBeLessThanOrEqual(0.55);
    const button = over(over([0, 0, 0], still[1].color), accent);
    expect(contrast(rgba(INK).slice(0, 3), button)).toBeGreaterThanOrEqual(7);
    expect(reads(accent, over(SKY_BLUE, still[1].color))).toBeGreaterThanOrEqual(4.5);
  });

  test("every prayer has its own colours, and each background fades into its own base", () => {
    expect(new Set(PRAYERS.map((p) => TONES[p].accent)).size).toBe(PRAYERS.length);
    for (const p of PRAYERS) {
      expect(TONES[p].video.at(-1)!.color).toBe(TONES[p].base);
      expect(TONES[p].still.at(-1)!.color).toBe(TONES[p].base);
      expect(SKY[p].at(-1)!.color).toBe(TONES[p].base);
    }
  });
});

describe("tonePrayer", () => {
  it("follows the real prayer times when they are known", () => {
    expect(tonePrayer(at(4, 0), TIMES)).toBe("isha");
    expect(tonePrayer(at(6, 0), TIMES)).toBe("fajr");
    expect(tonePrayer(at(14, 31), TIMES)).toBe("asr");
    expect(tonePrayer(at(16, 40), TIMES)).toBe("maghrib");
  });
  it("falls back to the time of day without a location", () => {
    expect([3, 8, 13, 16, 19, 22].map((h) => tonePrayer(at(h, 0), null))).toEqual(["isha", "fajr", "dhuhr", "asr", "maghrib", "isha"]);
  });
});
