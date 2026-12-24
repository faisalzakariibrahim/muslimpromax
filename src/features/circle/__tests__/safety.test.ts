const calls: any[] = [];
let error: any = null;
let blocks: any[] = [];
jest.mock("../../../lib/supabase", () => ({
  supabase: {
    rpc: async (fn: string, args: any) => (calls.push([fn, args]), { error }),
    from: () => ({ select: async () => ({ data: error ? null : blocks, error }) }),
  },
}));
import { leaveCircle, leaveNote, myHidden, reportMember } from "../safety";

beforeEach(() => {
  calls.length = 0;
  error = null;
  blocks = [];
});

it("leaves through the server, which hands the circle on", async () => {
  await leaveCircle("c1");
  expect(calls).toEqual([["leave_circle", { circle: "c1" }]]);
});
it("sends a report with a trimmed note", async () => {
  await reportMember("c1", "u2", "name", "  rude ");
  expect(calls).toEqual([["report_member", { circle: "c1", member: "u2", reason: "name", note: "rude" }]]);
});
it("says so when the daily report limit is reached", async () => {
  error = { code: "53400", message: "Too many reports today" };
  await expect(reportMember("c1", "u2", "name", "")).rejects.toThrow(/tomorrow/i);
});
it("does not pretend when leaving fails", async () => {
  error = { code: "500", message: "x" };
  await expect(leaveCircle("c1")).rejects.toThrow(/still in/i);
});
it("shows everyone when the hidden list can't be read", async () => {
  error = { code: "PGRST205" };
  expect(await myHidden()).toEqual([]);
  error = null;
  blocks = [{ blocked_id: "u2" }];
  expect(await myHidden()).toEqual(["u2"]);
});
it("warns what leaving does to the circle", () => {
  expect(leaveNote({ mine: false, others: 3 })).toMatch(/join again/i);
  expect(leaveNote({ mine: true, others: 3 })).toMatch(/longest/i);
  expect(leaveNote({ mine: true, others: 0 })).toMatch(/deleted/i);
});
