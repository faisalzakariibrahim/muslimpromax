import * as Location from "expo-location";

export type Fix = { lat: number; lng: number };

/** Gives up on something that may never answer, such as a location search. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(resolve, reject).finally(() => clearTimeout(t));
  });
}

/**
 * Where the person is, or null when location is off or can't be found. Never
 * throws, so a screen can still show everything else. `ask: false` only looks
 * when location is already allowed.
 */
export async function whereAmI({ ask = true, ms = 15_000 } = {}): Promise<Fix | null> {
  try {
    const { status } = await (ask ? Location.requestForegroundPermissionsAsync() : Location.getForegroundPermissionsAsync());
    if (status !== "granted") return null;
    const pos = (await Location.getLastKnownPositionAsync()) ?? (await withTimeout(Location.getCurrentPositionAsync({}), ms));
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    return null;
  }
}
