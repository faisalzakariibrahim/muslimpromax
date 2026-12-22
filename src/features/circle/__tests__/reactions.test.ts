jest.mock("../../../lib/supabase", () => ({ supabase: {} }));

import { tallyReactions } from "../circle";

describe("tallyReactions", () => {
  it("counts per post and flags my own", () => {
    const t = tallyReactions(
      [
        { feed_id: "a", user_id: "me", kind: "masha" },
        { feed_id: "a", user_id: "u2", kind: "masha" },
        { feed_id: "b", user_id: "u2", kind: "ameen" },
      ],
      "me"
    );
    expect(t.a).toEqual({ count: 2, mine: true });
    expect(t.b).toEqual({ count: 1, mine: false });
    expect(t.c).toBeUndefined();
  });

  it("handles a signed-out viewer", () => {
    expect(tallyReactions([{ feed_id: "a", user_id: "u", kind: "ameen" }], null).a.mine).toBe(false);
  });
});
