import { listSurahs, searchSurahs } from "../quran";

const found = (q: string) => searchSurahs(q).map((s) => s.id);

it.each([
  ["yasin", 36],
  ["Ya-Sin", 36],
  ["ya sin", 36],
  ["baqarah", 2],
  ["al baqarah", 2],
  ["ali imran", 3],
  ["cow", 2],
  ["الفاتحة", 1],
  ["36", 36],
])("%s finds surah %i", (q, id) => expect(found(q)).toContain(id));

it("shows every surah for an empty search", () => expect(searchSurahs("  ")).toHaveLength(listSurahs().length));
it("shows none for something that isn't there", () => expect(found("zzzz")).toEqual([]));
