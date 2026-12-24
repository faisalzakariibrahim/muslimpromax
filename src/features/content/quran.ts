import index from "./data/quran-index.json";

/**
 * Qur'an content — fully offline, authentic (Tanzil text via the `quran-json`
 * dataset, generated into ./data at build time). No network, no API.
 * The 13KB index powers the surah list; the full 2.9MB text loads lazily the
 * first time a surah is opened.
 */
export type SurahMeta = {
  id: number;
  name: string; // Arabic
  transliteration: string; // e.g. "Al-Fatihah"
  translation: string; // e.g. "The Opener"
  type: "meccan" | "medinan";
  total: number; // number of ayahs
};
export type Ayah = { id: number; ar: string; en: string; tr: string };
export type Surah = SurahMeta & { verses: Ayah[] };

export function listSurahs(): SurahMeta[] {
  return index as SurahMeta[];
}

let full: Surah[] | null = null;
export function getSurah(id: number): Surah | undefined {
  if (!full) full = require("./data/quran.json") as Surah[];
  return full.find((s) => s.id === id);
}

/** Only the letters and digits, so "yasin", "ya sin" and "Ya-Sin" all match. Arabic vowel marks are left out too. */
const plain = (t: string) => t.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function searchSurahs(q: string): SurahMeta[] {
  const s = plain(q);
  if (!s) return listSurahs();
  return listSurahs().filter(
    (x) => plain(x.transliteration).includes(s) || plain(x.translation).includes(s) || plain(x.name).includes(s) || String(x.id) === s
  );
}
