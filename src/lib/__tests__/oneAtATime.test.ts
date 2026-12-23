import { oneAtATime } from "../oneAtATime";

const tick = () => new Promise((r) => setTimeout(r, 1));

describe("oneAtATime", () => {
  it("never overlaps, and runs once more for calls made meanwhile", async () => {
    let active = 0, peak = 0, runs = 0;
    const job = oneAtATime(async () => {
      peak = Math.max(peak, ++active);
      await tick();
      active--;
      return ++runs;
    });
    const results = await Promise.all([job(), job(), job()]);
    expect(peak).toBe(1);
    expect(results).toEqual([1, 2, 2]);
  });

  it("recovers after a failure", async () => {
    let n = 0;
    const job = oneAtATime(async () => {
      if (++n === 1) throw new Error("no");
      return n;
    });
    const [a, b] = await Promise.allSettled([job(), job()]);
    expect(a.status).toBe("rejected");
    expect(b).toEqual({ status: "fulfilled", value: 2 });
    await expect(job()).resolves.toBe(3);
  });
});
