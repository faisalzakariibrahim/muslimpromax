import { buildAndroidSchedule, filterApps, normalizeSelection, selectionLabel, timeWindows, toggleSelection, upcoming } from "../androidSchedule";
import type { SalahWindow } from "../../../../modules/screen-time";

const w = (name: string, sh: number, sm: number, eh: number, em: number): SalahWindow => ({
  name,
  startHour: sh,
  startMinute: sm,
  endHour: eh,
  endMinute: em,
});

describe("Android schedule", () => {
  const day = new Date(2026, 11, 24, 9, 0, 0); // local time
  const today = [w("fajr", 5, 40, 6, 5), w("dhuhr", 12, 10, 12, 35), w("isha", 18, 30, 5, 41)];

  it("adds exact local start/end times and keeps hour/minute for iOS parity", () => {
    const [fajr, dhuhr] = timeWindows(today, day);
    expect(new Date(fajr.startAt!)).toEqual(new Date(2026, 11, 24, 5, 40));
    expect(new Date(fajr.endAt!)).toEqual(new Date(2026, 11, 24, 6, 5));
    expect(dhuhr.endAt! - dhuhr.startAt!).toBe(25 * 60_000);
    expect(dhuhr.startHour).toBe(12);
  });

  it("an Isha window until Fajr ends the next morning", () => {
    const isha = timeWindows(today, day)[2];
    expect(new Date(isha.endAt!)).toEqual(new Date(2026, 11, 25, 5, 41));
  });

  it("arms today and tomorrow", () => {
    const tomorrow = [w("fajr", 5, 41, 6, 6)];
    const all = buildAndroidSchedule(today, tomorrow, day);
    expect(all).toHaveLength(4);
    expect(new Date(all[3].startAt!)).toEqual(new Date(2026, 11, 25, 5, 41));
    expect(upcoming(all, day.getTime()).map((x) => x.name)).toEqual(["dhuhr", "isha", "fajr"]);
  });
});

describe("Android app selection", () => {
  it("stores a clean, sorted list without exempt apps or this app", () => {
    expect(
      normalizeSelection([" com.zeta ", "com.alpha", "com.alpha", "", "com.android.settings", "com.flicktek.muslimpromax"], "com.flicktek.muslimpromax")
    ).toEqual(["com.alpha", "com.zeta"]);
  });

  it("toggles an app in and out", () => {
    expect(toggleSelection(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleSelection(["a", "b"], "a")).toEqual(["b"]);
  });

  it("searches by name or package and lists chosen apps first", () => {
    const apps = [
      { packageName: "com.zhiliaoapp.musically", label: "TikTok" },
      { packageName: "com.instagram.android", label: "Instagram" },
      { packageName: "com.google.android.youtube", label: "YouTube" },
    ];
    expect(filterApps(apps, "").map((a) => a.label)).toEqual(["Instagram", "TikTok", "YouTube"]);
    expect(filterApps(apps, "", new Set(["com.google.android.youtube"]))[0].label).toBe("YouTube");
    expect(filterApps(apps, "musically").map((a) => a.label)).toEqual(["TikTok"]);
    expect(filterApps(apps, "  insta ").map((a) => a.label)).toEqual(["Instagram"]);
  });

  it("labels the count", () => {
    expect(selectionLabel(0)).toBe("Nothing selected");
    expect(selectionLabel(1)).toBe("1 app");
    expect(selectionLabel(4)).toBe("4 apps");
  });
});
