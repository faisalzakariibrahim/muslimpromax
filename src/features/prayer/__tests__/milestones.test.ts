const store = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
  },
}));

import { newBadge, badgeFor, seenBadges, markBadgeSeen } from "../milestones";

describe("newBadge", () => {
  it("is null before the first threshold", () => {
    expect(newBadge(29, [])).toBeNull();
  });

  it("awards Steadfast at 30 days", () => {
    expect(newBadge(30, [])?.title).toBe("Steadfast");
    expect(newBadge(45, [])?.days).toBe(30);
  });

  it("never re-awards a badge already seen", () => {
    expect(newBadge(30, [30])).toBeNull();
  });
});

describe("badgeFor", () => {
  it("finds badges by day count", () => {
    expect(badgeFor(30)?.ar).toBe("ثابت");
    expect(badgeFor(7)).toBeNull();
  });
});

describe("seen storage", () => {
  beforeEach(() => store.clear());

  it("round-trips per user without duplicates", async () => {
    expect(await seenBadges("u1")).toEqual([]);
    await markBadgeSeen("u1", 30);
    await markBadgeSeen("u1", 30);
    expect(await seenBadges("u1")).toEqual([30]);
    expect(await seenBadges("u2")).toEqual([]);
  });

  it("ignores corrupt stored data", async () => {
    store.set("mpm.badges.seen.u1", "{not json");
    expect(await seenBadges("u1")).toEqual([]);
    store.set("mpm.badges.seen.u1", JSON.stringify(["x", 30]));
    expect(await seenBadges("u1")).toEqual([30]);
  });
});
