jest.mock("@react-native-async-storage/async-storage", () => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn(async (k: string) => store[k] ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      store[k] = v;
    }),
    __reset: () => (store = {}),
  };
});

import {
  DHIKR,
  beadItems,
  splitIndex,
  layoutBeads,
  releaseAction,
  phaseFor,
  customDhikr,
  addToTotal,
  BEAD_SIZE,
  GAP_TOP,
  GAP_BOTTOM,
} from "../tasbih";

describe("beadItems", () => {
  it("builds 99 beads + imam with markers after 33 and 66", () => {
    const items = beadItems(100);
    expect(items.filter((i) => i.k === "bead")).toHaveLength(99);
    expect(items[items.length - 1]).toEqual({ k: "imam", n: 100 });
    expect(items.filter((i) => i.k === "marker")).toHaveLength(2);
    expect(items[33]).toEqual({ k: "marker" });
  });

  it("omits a marker right before the imam", () => {
    // 33 beads: the 33rd is the imam, no trailing marker.
    expect(beadItems(33).some((i) => i.k === "marker")).toBe(false);
  });
});

describe("layout", () => {
  const items = beadItems(100);

  it("skips markers when finding the next bead to pull", () => {
    expect(splitIndex(items, 0)).toBe(0);
    expect(splitIndex(items, 33)).toBe(34); // bead 33 at 32, marker at 33, bead 34 at 34
  });

  it("stacks the next bead just above the gap and counted beads below it", () => {
    const g = layoutBeads(items, 1);
    expect(g.tops[g.split] + BEAD_SIZE.bead[1]).toBe(GAP_TOP);
    expect(g.tops[0]).toBe(GAP_BOTTOM);
    expect(g.down).toBe(GAP_BOTTOM - GAP_TOP + BEAD_SIZE.bead[1]);
  });

  it("can't undo at zero", () => {
    const g = layoutBeads(items, 0);
    expect(g.up).toBe(GAP_BOTTOM - GAP_TOP);
    expect(g.undoStart).toBe(0);
  });
});

describe("releaseAction", () => {
  const g = { down: 100, up: 100 };
  it("counts past halfway", () => expect(releaseAction(50, 50, g)).toBe("count"));
  it("needs a slow push to undo", () => {
    expect(releaseAction(-60, 120, g)).toBeNull();
    expect(releaseAction(-60, 400, g)).toBe("undo");
  });
  it("snaps back otherwise", () => expect(releaseAction(20, 400, g)).toBeNull());
});

describe("phaseFor", () => {
  const set = DHIKR[0];
  it("walks 33 · 33 · 34", () => {
    expect(phaseFor(set, 0)).toMatchObject({ index: 0, inPhase: 0 });
    expect(phaseFor(set, 33)).toMatchObject({ index: 1, inPhase: 0 });
    expect(phaseFor(set, 70)).toMatchObject({ index: 2, inPhase: 4 });
    expect(phaseFor(set, 100)).toMatchObject({ index: 2, inPhase: 34 });
  });
  it("is null for single-phrase dhikr", () => expect(phaseFor(DHIKR[1], 5)).toBeNull());
});

describe("customDhikr", () => {
  it("trims and caps text", () => {
    const d = customDhikr("  " + "x".repeat(60), 33);
    expect(d.label).toHaveLength(40);
    expect(d.target).toBe(33);
  });
  it("falls back when empty", () => expect(customDhikr("  ", 99).label).toBe("Your dhikr"));
});

describe("totals", () => {
  it("never goes below zero on undo", async () => {
    expect(await addToTotal("x", 1)).toBe(1);
    expect(await addToTotal("x", -1)).toBe(0);
    expect(await addToTotal("x", -1)).toBe(0);
  });
});
