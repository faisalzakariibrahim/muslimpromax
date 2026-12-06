/**
 * Qibla math. Pure functions only; the bearing itself comes from adhan
 * (`qiblaDirection` in lib/prayerTimes).
 */
export const KAABA = { lat: 21.4225, lng: 39.8262 };

const RAD = Math.PI / 180;

/** Great-circle distance to the Kaaba in km (haversine). */
export function distanceToKaabaKm(lat: number, lng: number): number {
  const p1 = lat * RAD;
  const p2 = KAABA.lat * RAD;
  const dp = (KAABA.lat - lat) * RAD;
  const dl = (KAABA.lng - lng) * RAD;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** 0..360 → N, NE, E, … */
export function cardinal(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(norm(deg) / 45) % 8];
}

export function norm(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Signed turn from `heading` to `bearing`, in -180..180 (positive = turn right). */
export function turnDelta(bearing: number, heading: number): number {
  return norm(bearing - heading + 180) - 180;
}

export const ALIGN_TOLERANCE = 5;

export function guidance(bearing: number, heading: number): { aligned: boolean; text: string } {
  const d = turnDelta(bearing, heading);
  if (Math.abs(d) < ALIGN_TOLERANCE) return { aligned: true, text: "You're facing the Qibla" };
  return { aligned: false, text: `Turn ${d > 0 ? "right" : "left"} ${Math.abs(Math.round(d))}°` };
}

/** "43.6532° N, 79.3832° W" */
export function formatCoords(lat: number, lng: number): string {
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? "E" : "W"}`;
}
