import data from "./data/duas.json";
import sourced from "./data/duas-sourced.json";

/**
 * Dua / Adhkar — authentic Arabic supplications from the Hisnul-Muslim-style
 * `azkar` dataset (134 categories), bundled offline, Arabic only.
 *
 * Sourced collections (Morning, Evening, After Salah, Daily, Selected) come
 * with transliteration, English, the hadith source and its benefit, from the
 * MIT-licensed "Dua & Dhikr" dataset by Fitrahive
 * (https://github.com/fitrahive/dua-dhikr, see data/duas-sourced.LICENSE.txt).
 * Rebuild with scripts/build-sourced-duas.py. Nothing here is machine-translated.
 */
export type DuaItem = { ar: string; count: number; note: string | null };
export type DuaCategory = {
  id: number;
  title: string; // Arabic category title
  titleEn: string | null; // English label where available
  items: DuaItem[];
};

export function listDuaCategories(): DuaCategory[] {
  return data as DuaCategory[];
}

export function getDuaCategory(id: number): DuaCategory | undefined {
  return (data as DuaCategory[]).find((c) => c.id === id);
}

export type SourcedDua = {
  title: string;
  ar: string;
  tr: string; // transliteration
  en: string; // translation
  notes: string | null; // e.g. "Recite 3x"
  count: number; // times to repeat
  source: string | null;
  benefit: string | null;
};
export type SourcedCollection = { slug: string; title: string; titleAr: string; items: SourcedDua[] };

/** Route id for a sourced collection, distinct from the numeric Arabic ids. */
export const sourcedRouteId = (slug: string) => `s-${slug}`;

export function listSourcedCollections(): SourcedCollection[] {
  return sourced as SourcedCollection[];
}

export function getSourcedCollection(routeId: string): SourcedCollection | undefined {
  if (!routeId.startsWith("s-")) return undefined;
  const slug = routeId.slice(2);
  return (sourced as SourcedCollection[]).find((c) => c.slug === slug);
}
