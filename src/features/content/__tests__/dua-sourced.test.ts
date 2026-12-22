import { listSourcedCollections, getSourcedCollection, sourcedRouteId, getDuaCategory } from "../dua";

describe("sourced duas", () => {
  const cols = listSourcedCollections();
  it("has five collections and 97 duas", () => {
    expect(cols.map((c) => c.slug)).toEqual(["morning-dhikr", "evening-dhikr", "dhikr-after-salah", "daily-dua", "selected-dua"]);
    expect(cols.reduce((n, c) => n + c.items.length, 0)).toBe(97);
  });
  it("every dua has Arabic, transliteration and English", () => {
    for (const c of cols) for (const d of c.items) {
      expect(d.ar.length).toBeGreaterThan(3);
      expect(d.tr.length).toBeGreaterThan(3);
      expect(d.en.length).toBeGreaterThan(3);
      expect(d.count).toBeGreaterThanOrEqual(1);
    }
  });
  it("parses repeat counts from notes", () => {
    const all = cols.flatMap((c) => c.items);
    for (const d of all) {
      if (/^(Read|Recite) 3x$/.test(d.notes ?? "")) expect(d.count).toBe(3);
      if (/^(Read|Recite) 100x/.test(d.notes ?? "")) expect(d.count).toBe(100);
    }
  });
  it("routes sourced and Arabic ids separately", () => {
    expect(getSourcedCollection(sourcedRouteId("morning-dhikr"))?.title).toBe("Morning Adhkar");
    expect(getSourcedCollection("1")).toBeUndefined();
    expect(getDuaCategory(Number("s-morning-dhikr"))).toBeUndefined();
  });
  it("normalizes sources", () => {
    const srcs = cols.flatMap((c) => c.items.map((d) => d.source ?? ""));
    expect(srcs.some((s) => s.startsWith("HR."))).toBe(false);
    expect(srcs.some((s) => s.includes("Tirmidzi"))).toBe(false);
  });
});
