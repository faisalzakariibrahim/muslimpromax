/**
 * Where this phone keeps its spoken alerts. iOS reads notification sounds from
 * Library/Sounds; Android gets them from the app's own files (see
 * modules/alert-sounds). The website version is in clipStore.web.ts.
 */
import { Platform } from "react-native";
import * as Legacy from "expo-file-system/legacy";
import { File } from "expo-file-system";

const doc = Legacy.documentDirectory;
const DIR = !doc ? null : Platform.OS === "ios" ? doc.replace(/Documents\/?$/, "Library/Sounds/") : `${doc}voice/`;

export const clipsSupported = () => DIR !== null;

export const clipUri = async (name: string): Promise<string | null> => (DIR && (await hasClip(name)) ? DIR + name : null);

export async function hasClip(name: string): Promise<boolean> {
  return !!DIR && !!(await Legacy.getInfoAsync(DIR + name).catch(() => null))?.exists;
}

export async function saveClip(name: string, base64: string): Promise<void> {
  await Legacy.makeDirectoryAsync(DIR!, { intermediates: true }).catch(() => {});
  await Legacy.writeAsStringAsync(DIR + name, base64, { encoding: Legacy.EncodingType.Base64 });
}

/** Removes every spoken alert except the ones named. */
export async function pruneClips(keep: string[] = []): Promise<void> {
  if (!DIR) return;
  for (const f of await Legacy.readDirectoryAsync(DIR).catch(() => [] as string[]))
    if (f.startsWith("mpm-voice-") && !keep.includes(f)) await Legacy.deleteAsync(DIR + f, { idempotent: true });
}

/** Builds a new clip from a saved one and a sound bundled with the app. */
export async function mixClip(from: string, bundled: string, to: string, mix: (a: Uint8Array, b: Uint8Array) => Uint8Array): Promise<void> {
  const tmp = `${Legacy.cacheDirectory}${bundled}`;
  // iOS keeps bundled alert sounds beside the app; Android as a named resource.
  const source = Platform.OS === "ios" ? `${Legacy.bundleDirectory}${bundled}` : bundled.replace(/\.wav$/, "");
  await Legacy.copyAsync({ from: source, to: tmp });
  const out = mix(await new File(DIR + from).bytes(), await new File(tmp).bytes());
  const file = new File(DIR + to);
  file.create({ overwrite: true });
  await file.write(out);
  await Legacy.deleteAsync(tmp, { idempotent: true });
}
