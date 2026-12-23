import zones from "./timeZoneCountries.json";

/** Only countries whose prayer rules differ from the worldwide default are listed. */
const COUNTRY = new Map(Object.entries(zones).flatMap(([country, list]) => list.map((z) => [z, country] as const)));

export function countryFromTimeZone(zone: string | undefined): string | null {
  return (zone && COUNTRY.get(zone)) || null;
}
