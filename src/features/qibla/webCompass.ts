/** The compass in a phone's browser. The installed app uses the phone's own compass instead. */
type Reading = { webkitCompassHeading?: number; alpha: number | null; absolute: boolean };
type AskFirst = { requestPermission?: () => Promise<"granted" | "denied"> };

/** Degrees clockwise from north, or null when the reading isn't tied to north. */
export function headingFrom(e: Reading): number | null {
  if (typeof e.webkitCompassHeading === "number") return e.webkitCompassHeading;
  return e.absolute && e.alpha !== null ? (360 - e.alpha) % 360 : null;
}

const source = () => (typeof DeviceOrientationEvent === "undefined" ? null : (DeviceOrientationEvent as unknown as AskFirst));

/** iPhones share the compass only after a tap. */
export const webCompassNeedsTap = () => !!source()?.requestPermission;

export async function allowWebCompass(): Promise<boolean> {
  const ask = source()?.requestPermission;
  if (!ask) return true;
  return (await ask().catch(() => "denied" as const)) === "granted";
}

/** Calls back with each new heading. Returns a function that stops it. */
export function watchWebCompass(onHeading: (deg: number) => void): () => void {
  const read = (e: Event) => {
    const h = headingFrom(e as unknown as Reading);
    if (h !== null) onHeading(h);
  };
  const names = ["deviceorientationabsolute", "deviceorientation"];
  names.forEach((n) => window.addEventListener(n, read));
  return () => names.forEach((n) => window.removeEventListener(n, read));
}
