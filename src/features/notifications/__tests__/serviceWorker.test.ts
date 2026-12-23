import fs from "fs";
import path from "path";
import vm from "vm";

/** Runs the real public/sw.js with a pretend browser around it. */
const NOON = Date.UTC(2026, 11, 23, 17, 0);
function worker(saved: unknown, now = NOON, windows: any[] = []) {
  const on: Record<string, (e: any) => void> = {};
  const shown: { title: string; options: any }[] = [];
  const opened: string[] = [];
  class FakeDate extends Date {
    static now() { return now; }
  }
  const self: any = {
    addEventListener: (k: string, f: any) => (on[k] = f),
    registration: { showNotification: async (title: string, options: any) => void shown.push({ title, options }) },
    clients: { matchAll: async () => windows, openWindow: async (u: string) => void opened.push(u), claim: async () => {} },
    skipWaiting: async () => {},
  };
  const caches = { open: async () => ({ match: async () => (saved ? { json: async () => saved } : undefined) }) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../../../public/sw.js"), "utf8"), { self, caches, Date: FakeDate, Promise, console });
  const fire = async (k: string, e: object = {}) => {
    let p: Promise<unknown> = Promise.resolve();
    on[k]({ ...e, waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  return { fire, shown, opened };
}
const saved = (name: string) => ({
  name,
  alerts: [
    { at: NOON - 600_000, prayer: "dhuhr", kind: "reminder", minutes: 10 },
    { at: NOON, prayer: "dhuhr", kind: "adhan" },
    { at: NOON + 9e6, prayer: "asr", kind: "adhan" },
  ],
});

it.each(["Faisal", "Maryam", "محمد"])("greets %s by their own name", async (name) => {
  const w = worker(saved(name), NOON + 4000);
  await w.fire("push");
  expect(w.shown[0].title).toBe(`${name}, it's time for Dhuhr`);
});
it("has a greeting for someone without a name, or without saved times", async () => {
  const a = worker(saved(""));
  await a.fire("push");
  expect(a.shown[0].title).toBe("It's time for Dhuhr");
  const b = worker(null);
  await b.fire("push");
  expect(b.shown[0].title).toBe("It's time to pray");
});
it("says when a prayer is coming up", async () => {
  const w = worker(saved("Faisal"), NOON - 598_000);
  await w.fire("push");
  expect(w.shown[0].title).toBe("Dhuhr is in 10 minutes");
});
it("stays silent while the app is on screen, which speaks for itself", async () => {
  const w = worker(saved("Faisal"), NOON, [{ visibilityState: "visible" }]);
  await w.fire("push");
  expect(w.shown[0].options.silent).toBe(true);
});
it("opens the prayer page when tapped", async () => {
  const w = worker(saved("Faisal"));
  await w.fire("notificationclick", { notification: { close() {}, data: { url: "/prayer-time?prayer=dhuhr" } } });
  expect(w.opened).toEqual(["/prayer-time?prayer=dhuhr"]);
});
