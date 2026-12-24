/** How the app reads the server's circle rules: join results, limits, and the leaderboard. */
const db = { rpc: { data: null as any, error: null as any }, calls: [] as [string, any][], feed: [] as any[] };
jest.mock("../../../lib/supabase", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "me" } } }) },
    rpc: async (fn: string, args: any) => (db.calls.push([fn, args]), db.rpc),
    from: (table: string) =>
      table === "circle_feed"
        ? { insert: async (row: any) => void db.feed.push(row) }
        : { select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) },
  },
}));

import { circleErrorMessage, joinByCode, leaderboard } from "../circle";

beforeEach(() => {
  db.rpc = { data: null, error: null };
  db.calls = [];
  db.feed = [];
});

describe("joinByCode against the server's list result", () => {
  it("joins with the one circle the server returns", async () => {
    db.rpc = { data: [{ id: "c1", name: "Family" }], error: null };
    expect((await joinByCode("Q9J3AU3HYE")).id).toBe("c1");
    expect(db.feed).toEqual([{ circle_id: "c1", user_id: "me", kind: "join", payload: {} }]);
  });

  it("treats an empty list as an unknown code", async () => {
    db.rpc = { data: [], error: null };
    await expect(joinByCode("Q9J3AU3HYE")).rejects.toThrow(/No circle uses that code/);
    expect(db.feed).toHaveLength(0);
  });

  it("explains the lockout after too many wrong codes", async () => {
    db.rpc = { data: null, error: { code: "53400", message: "too_many_attempts" } };
    await expect(joinByCode("Q9J3AU3HYE")).rejects.toThrow(/Wait an hour/);
  });

  it("explains a full circle", async () => {
    db.rpc = { data: null, error: { code: "53300", message: "circle_full" } };
    await expect(joinByCode("Q9J3AU3HYE")).rejects.toThrow(/full/);
  });
});

describe("circleErrorMessage", () => {
  it("leaves other errors alone", () => {
    expect(circleErrorMessage({ message: "network down" })).toBeNull();
    expect(circleErrorMessage(null)).toBeNull();
    expect(circleErrorMessage({ message: "too_many_circles" })).toMatch(/Leave one/);
  });
});

describe("leaderboard", () => {
  it("comes from the server, ranked by Noor", async () => {
    db.rpc = {
      data: [
        { user_id: "a", username: "a", display_name: null, avatar_emoji: "🕌", noor_score: 60, current_streak: 1 },
        { user_id: "b", username: "b", display_name: null, avatar_emoji: "🕌", noor_score: 90, current_streak: 5 },
      ],
      error: null,
    };
    const rows = await leaderboard("c1");
    expect(db.calls).toEqual([["circle_leaderboard", { circle: "c1" }]]);
    expect(rows.map((r) => r.user_id)).toEqual(["b", "a"]);
  });

  it("reports a refusal instead of an empty board", async () => {
    db.rpc = { data: null, error: { code: "42501", message: "Not in this circle" } };
    await expect(leaderboard("c1")).rejects.toMatchObject({ code: "42501" });
  });
});
