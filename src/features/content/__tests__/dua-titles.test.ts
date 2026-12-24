import { listDuaCategories } from "../dua";

/** English titles must say what the Arabic title says. */
it.each([
  ["دعاء سجود التلاوة", "Prostration of Recitation"],
  ["التشهد", "The Tashahhud"],
  ["دعاء صلاة الاستخارة", "Istikhara (Seeking Guidance)"],
  ["أذكار النوم", "Before Sleep"],
  ["الذكر عند الخروج من المنزل", "Leaving Home"],
  ["الذكر عند دخول المنزل", "Entering Home"],
  ["دعاء دخول المسجد", "Entering the Masjid"],
  ["دعاء الخروج من المسجد", "Leaving the Masjid"],
])("%s is called %s", (ar, en) => {
  expect(listDuaCategories().find((c) => c.title === ar)?.titleEn).toBe(en);
});

it("never uses one English title twice", () => {
  const names = listDuaCategories().flatMap((c) => c.titleEn ?? []);
  expect(new Set(names).size).toBe(names.length);
});
