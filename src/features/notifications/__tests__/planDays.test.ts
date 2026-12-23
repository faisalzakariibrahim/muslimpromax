import { planDays, renewAt, MAX_ALERTS } from "../plan";
import { PRAYERS, PrayerName } from "../../../lib/prayerTimes";

const HOURS: Record<PrayerName, [number, number]> = { fajr: [5, 30], dhuhr: [11, 45], asr: [14, 15], maghrib: [16, 30], isha: [18, 0] };
const timesFor = (day: Date) =>
  Object.fromEntries(
    PRAYERS.map((p) => [p, new Date(day.getFullYear(), day.getMonth(), day.getDate(), ...HOURS[p])])
  ) as Record<PrayerName, Date>;
const now = new Date(2026, 11, 22, 12, 0); // after Dhuhr
const DAY = 86_400_000;

describe("planDays", () => {
  it("keeps alerts coming for at least five days without opening the app", () => {
    const plan = planDays(timesFor, now, 10);
    const last = plan[plan.length - 1];
    expect(last.at.getTime() - now.getTime()).toBeGreaterThan(5 * DAY);
  });

  it("covers longer when there is no heads-up alert", () => {
    const plan = planDays(timesFor, now, 0);
    expect(plan[plan.length - 1].at.getTime() - now.getTime()).toBeGreaterThan(10 * DAY);
  });

  it("stays under the 64 alerts an iPhone keeps, with room for the reopen note", () => {
    expect(MAX_ALERTS).toBeLessThan(64);
    for (const lead of [0, 5, 10, 15]) expect(planDays(timesFor, now, lead).length).toBeLessThanOrEqual(MAX_ALERTS);
  });

  it("starts with what is next, in time order, with nothing in the past", () => {
    const plan = planDays(timesFor, now, 10);
    expect(plan[0]).toMatchObject({ name: "asr", kind: "reminder" });
    for (let i = 1; i < plan.length; i++) expect(plan[i].at.getTime()).toBeGreaterThan(plan[i - 1].at.getTime());
    expect(plan[0].at.getTime()).toBeGreaterThan(now.getTime());
  });

  it("never ends on a heads-up whose prayer alert was cut off", () => {
    for (const max of [1, 2, 3, 4, 5, 6, 7]) {
      const plan = planDays(timesFor, now, 10, max);
      if (plan.length) expect(plan[plan.length - 1].kind).toBe("adhan");
    }
  });
});

describe("renewAt", () => {
  it("asks to reopen the app soon after the last alert", () => {
    const plan = planDays(timesFor, now, 10);
    expect(renewAt(plan)!.getTime() - plan[plan.length - 1].at.getTime()).toBe(30 * 60_000);
  });
  it("asks nothing when nothing is planned", () => {
    expect(renewAt([])).toBeNull();
  });
});
