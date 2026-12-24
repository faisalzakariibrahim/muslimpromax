/** Period Pause must never touch the profile, which circle members can read. */
const writes: string[] = [];
let open: any[] = [];
let failure: any = null;
jest.mock("../../../lib/supabase", () => {
  const chain = (table: string): any => {
    const q: any = {
      select: () => q,
      eq: () => q,
      limit: () => q,
      is: () => q,
      insert: () => (writes.push(table), q),
      update: () => (writes.push(table), q),
      then: (ok: any) => ok({ data: open, error: failure }),
    };
    return q;
  };
  return { supabase: { auth: { getUser: async () => ({ data: { user: { id: "me" } } }) }, from: chain } };
});
import { endPeriodPause, isPaused, startPeriodPause } from "../prayerLog";

beforeEach(() => {
  writes.length = 0;
  open = [];
  failure = null;
});

it("turns on and off without writing to the shared profile", async () => {
  await startPeriodPause();
  await endPeriodPause();
  expect(writes).toEqual(["streak_pauses", "streak_pauses"]);
});
it("is on while a pause has no end date", async () => {
  expect(await isPaused()).toBe(false);
  open = [{ id: "p" }];
  expect(await isPaused()).toBe(true);
});
it("reports a failed save instead of pretending it worked", async () => {
  failure = new Error("offline");
  await expect(startPeriodPause()).rejects.toThrow("offline");
});
it("treats 'a pause is already on' from the server as done", async () => {
  failure = { code: "23505", message: "pause_already_on" };
  await expect(startPeriodPause()).resolves.toBeUndefined();
});
