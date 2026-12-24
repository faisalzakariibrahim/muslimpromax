/** Prayer logs go through the server's log_prayer RPC; the app never writes scores or streaks. */
const db = {
  rpc: {} as Record<string, { data: any; error: any }>,
  calls: [] as [string, any][],
  writes: [] as string[],
  feed: [] as any[],
};
jest.mock("../../../lib/supabase", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "me" } } }) },
    rpc: async (fn: string, args: any) => (db.calls.push([fn, args]), db.rpc[fn] ?? { data: null, error: null }),
    from: (table: string) => {
      const q: any = {
        select: () => q,
        eq: () => q,
        order: async () => ({ data: [{ circles: { id: "c1", name: "Family" } }], error: null }),
        insert: async (row: any) => (db.writes.push(table), table === "circle_feed" && db.feed.push(row), { error: null }),
        update: () => (db.writes.push(table), q),
        upsert: () => (db.writes.push(table), q),
      };
      return q;
    },
  },
}));

import { logPrayer, logPrayerParams, recomputeStreak } from "../prayerLog";

const saved = (over: Partial<Record<string, unknown>> = {}) => ({
  data: [{ id: "p1", status: "on_time", verified: false, local_date: "2026-12-24", current_streak: 2, noor_score: 60, ...over }],
  error: null,
});

beforeEach(() => {
  db.rpc = {};
  db.calls = [];
  db.writes = [];
  db.feed = [];
});

describe("logPrayerParams", () => {
  const at = new Date(2026, 11, 24, 12, 30);
  it("sends the local day, the start time and the device timezone", () => {
    const p = logPrayerParams({ name: "dhuhr", scheduledAt: at, status: "on_time", method: "honor" }, new Date(2026, 11, 24, 12, 40), "Asia/Dubai");
    expect(p).toEqual({
      p_name: "dhuhr",
      p_status: "on_time",
      p_scheduled_at: at.toISOString(),
      p_local_date: "2026-12-24",
      p_method: "honor",
      p_tz: "Asia/Dubai",
    });
  });
  it("never asks for manual verification", () => {
    expect(logPrayerParams({ name: "asr", scheduledAt: at, status: "late", method: "manual" }, at, null).p_method).toBe("honor");
    expect(logPrayerParams({ name: "asr", scheduledAt: at, status: "late", method: "proof_ai" }, at, null).p_method).toBe("proof_ai");
  });
});

describe("logPrayer", () => {
  const opts = { name: "fajr" as const, scheduledAt: new Date(), status: "on_time" as const, method: "honor" as const };

  it("writes only through the RPC, never to tables or the profile", async () => {
    db.rpc.log_prayer = saved();
    const row = await logPrayer({ ...opts, share: false });
    expect(db.calls.map((c) => c[0])).toEqual(["log_prayer"]);
    expect(db.writes).toEqual([]);
    expect(row.current_streak).toBe(2);
  });

  it("shares what the server kept: a late result is not posted as on time", async () => {
    db.rpc.log_prayer = saved({ status: "late" });
    await logPrayer(opts);
    expect(db.feed).toEqual([]);
  });

  it("shares the server's verified flag, not the app's claim", async () => {
    db.rpc.log_prayer = saved({ verified: false });
    await logPrayer({ ...opts, method: "proof_ai", verified: true });
    expect(db.feed).toEqual([{ circle_id: "c1", user_id: "me", kind: "prayed_on_time", payload: { prayer: "fajr", verified: false } }]);
  });

  it("reports a refusal (e.g. a day out of range)", async () => {
    db.rpc.log_prayer = { data: null, error: { code: "22008", message: "date_out_of_range" } };
    await expect(logPrayer(opts)).rejects.toMatchObject({ code: "22008" });
  });
});

describe("recomputeStreak", () => {
  it("reads the server's streak and writes nothing", async () => {
    db.rpc.my_stats = { data: [{ current_streak: 7, longest_streak: 9, noor_score: 80 }], error: null };
    expect(await recomputeStreak()).toBe(7);
    expect(db.writes).toEqual([]);
  });
});
