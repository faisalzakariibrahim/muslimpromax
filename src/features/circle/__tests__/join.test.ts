/** In-memory stand-in for the three Supabase calls that joining makes. */
const db = { mine: [] as any[], feed: [] as any[], rpcError: null as any };
jest.mock("../../../lib/supabase", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "me" } } }) },
    rpc: async () => (db.rpcError ? { data: null, error: db.rpcError } : { data: { id: "c1", name: "Family" }, error: null }),
    from: (table: string) =>
      table === "circle_feed"
        ? { insert: async (row: any) => void db.feed.push(row) }
        : { select: () => ({ eq: () => ({ order: async () => ({ data: db.mine, error: null }) }) }) },
  },
}));

import { joinByCode } from "../circle";

beforeEach(() => {
  db.mine = [];
  db.feed = [];
  db.rpcError = null;
});

describe("joinByCode", () => {
  it("announces a new member to the circle", async () => {
    expect((await joinByCode("1BD3F0")).id).toBe("c1");
    expect(db.feed).toHaveLength(1);
    expect(db.feed[0].kind).toBe("join");
  });

  it("does not announce someone who is already a member", async () => {
    db.mine = [{ circles: { id: "c1", name: "Family" } }];
    expect((await joinByCode("1BD3F0")).id).toBe("c1");
    expect(db.feed).toHaveLength(0);
  });

  it("explains an unknown code in plain words", async () => {
    db.rpcError = { code: "P0002", message: "Circle not found" };
    await expect(joinByCode("FFFFFF")).rejects.toThrow(/code/i);
  });
});
