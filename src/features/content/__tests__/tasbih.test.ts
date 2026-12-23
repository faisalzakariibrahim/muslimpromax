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
  strandX,
  strandTilt,
  beadPicture,
  dragOffsets,
  settleStrand,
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

describe("strand", () => {
  const items = beadItems(100);

  it("hangs the starting imam under every counted bead", () => {
    expect(layoutBeads(items, 0).base).toBe(GAP_BOTTOM);
    const g = layoutBeads(items, 34); // 34 beads and one divider below the gap
    expect(g.base).toBe(GAP_BOTTOM + 34 * BEAD_SIZE.bead[1] + BEAD_SIZE.marker[1]);
  });

  it("leaves the last imam exactly where the next round's first one hangs", () => {
    const end = layoutBeads(items, 100);
    expect(end.tops[items.length - 1]).toBe(layoutBeads(items, 0).base);
  });

  it("bows to the right in the middle and is straight across the gap", () => {
    const mid = (GAP_TOP + GAP_BOTTOM) / 2;
    expect(strandX(mid)).toBeGreaterThan(strandX(0));
    expect(strandX(mid)).toBeGreaterThan(strandX(440));
    expect(Math.abs(strandTilt(mid))).toBeLessThan(0.5);
    // On tall screens it must not run off the side.
    for (let y = -400; y <= 840; y += 20) {
      expect(Math.abs(strandX(y))).toBeLessThan(90);
      expect(Math.abs(strandTilt(y))).toBeLessThan(20);
    }
  });

  it("turns each piece to follow the cord", () => {
    for (const y of [40, 150, 300, 420]) {
      const slope = (strandX(y + 1) - strandX(y - 1)) / 2;
      expect(Math.tan((-strandTilt(y) * Math.PI) / 180)).toBeCloseTo(slope, 3);
    }
  });

  it("never puts the same bead picture twice in a row", () => {
    for (let n = 1; n < 100; n++) expect(beadPicture(n)).not.toBe(beadPicture(n + 1));
    expect(new Set(Array.from({ length: 100 }, (_, n) => beadPicture(n + 1)))).toEqual(new Set([0, 1, 2, 3]));
  });
});

describe("dragOffsets", () => {
  const items = beadItems(100);
  const g = layoutBeads(items, 5);
  const gap = GAP_BOTTOM - GAP_TOP;

  it("moves only the next bead until it touches the counted ones", () => {
    const off = dragOffsets(g, gap - 1);
    expect(off(g.split)).toBe(gap - 1);
    expect(off(g.split - 1)).toBe(0);
    expect(off(g.split + 1)).toBe(0);
    expect(off(-1)).toBe(0);
  });

  it("then pushes the counted beads and the hanging imam down with it", () => {
    const off = dragOffsets(g, gap + 20);
    expect(off(g.split - 1)).toBe(20);
    expect(off(0)).toBe(20);
    expect(off(-1)).toBe(20);
  });

  it("pushes the waiting beads up when undoing past the gap", () => {
    const off = dragOffsets(g, -(gap + 12));
    expect(off(g.undoStart)).toBe(-(gap + 12));
    expect(off(g.split)).toBe(-12);
    expect(off(g.undoStart - 1)).toBe(0);
  });

  it("stops at a full pull, and doesn't move what isn't there", () => {
    expect(dragOffsets(g, 9999)(g.split)).toBe(g.down);
    expect(dragOffsets(layoutBeads(items, 0), -50)(0)).toBe(0);
    expect(dragOffsets(layoutBeads(items, 100), 50)(-1)).toBe(0);
  });
});

describe("settleStrand", () => {
  const h = BEAD_SIZE.bead[1];
  const gap = GAP_BOTTOM - GAP_TOP;

  it("slides the counted bead until it taps the pile, then all move together", () => {
    // Just counted bead 3 (index 2): the pile below is one bead too high.
    const from = new Map([[-1, -h], [0, -h], [1, -h], [2, -(gap + h)], [3, -h], [4, -h]]);
    const { meet, ms } = settleStrand(from, 3, 1);
    expect([...meet]).toEqual([-1, 0, 1, 2, 3, 4].map((k) => [k, -h]));
    expect(ms).toBeGreaterThan(80);
    expect(ms).toBeLessThan(150);
  });

  it("does the same upwards when undoing", () => {
    const from = new Map([[-1, h], [0, h], [1, gap + h], [2, h], [3, h]]);
    expect([...settleStrand(from, 1, -1).meet.values()]).toEqual([h, h, h, h, h]);
  });

  it("doesn't wait when the bead already touches", () => {
    expect(settleStrand(new Map([[-1, -10], [0, -10], [1, -h]]), 1, 1).ms).toBe(0);
  });

  it("hurries when counts come faster than beads settle", () => {
    const slow = settleStrand(new Map([[-1, -h], [0, -(gap + h)]]), 1, 1).ms;
    const fast = settleStrand(new Map([[-1, -2 * h], [0, -(gap + 2 * h)]]), 1, 1).ms;
    expect(fast).toBeLessThan(slow / 2);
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
