const store = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
  },
}));

import { loadOrder, mergeOrder, moveTo, resetOrder, saveOrder, slotAt, slotPosition } from "../order";

const ALL = ["a", "b", "c", "d"];
beforeEach(() => store.clear());

describe("mergeOrder", () => {
  it("keeps the saved order", () => {
    expect(mergeOrder(["c", "a", "d", "b"], ALL)).toEqual(["c", "a", "d", "b"]);
  });
  it("adds icons that arrived in a newer version", () => {
    expect(mergeOrder(["c", "a"], ALL)).toEqual(["c", "a", "b", "d"]);
  });
  it("drops icons that no longer exist, and repeats", () => {
    expect(mergeOrder(["zzz", "b", "b", "a"], ALL)).toEqual(["b", "a", "c", "d"]);
  });
  it("falls back to the standard order for damaged data", () => {
    for (const bad of [null, "x", 5, {}, [1, null]]) expect(mergeOrder(bad, ALL)).toEqual(ALL);
  });
});

describe("moveTo", () => {
  it("moves an icon later and earlier, sliding the others", () => {
    expect(moveTo(ALL, "a", 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveTo(ALL, "d", 0)).toEqual(["d", "a", "b", "c"]);
  });
  it("stops at the ends", () => {
    expect(moveTo(ALL, "a", -1)).toEqual(ALL);
    expect(moveTo(ALL, "a", 99)).toEqual(["b", "c", "d", "a"]);
  });
  it("leaves the original list alone", () => {
    const list = [...ALL];
    moveTo(list, "a", 3);
    expect(list).toEqual(ALL);
  });
});

describe("grid slots", () => {
  const grid = { cols: 4, cellW: 90, cellH: 120, count: 10 };
  it("finds the slot under the middle of a dragged icon", () => {
    for (let i = 0; i < grid.count; i++) {
      const p = slotPosition(i, grid);
      expect(slotAt(p.x + 20, p.y - 20, grid)).toBe(i);
    }
  });
  it("keeps a drag outside the grid on a real slot", () => {
    expect(slotAt(-500, -500, grid)).toBe(0);
    expect(slotAt(5000, 5000, grid)).toBe(9);
  });
});

describe("saved order", () => {
  it("is remembered on the device until reset", async () => {
    await saveOrder(["b", "a", "d", "c"]);
    expect(await loadOrder(ALL)).toEqual(["b", "a", "d", "c"]);
    await resetOrder();
    expect(await loadOrder(ALL)).toEqual(ALL);
  });
  it("survives damaged storage", async () => {
    await saveOrder(ALL);
    for (const k of store.keys()) store.set(k, "{oops");
    expect(await loadOrder(ALL)).toEqual(ALL);
  });
});
