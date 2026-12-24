/**
 * Browsers only play sound after the person has touched the page, and iPhones
 * remember that for one player, not the whole page. So there is one player,
 * unlocked by the first touch and reused for everything.
 */
import { Asset } from "expo-asset";

export type Sound = number | string;
/** A tenth of a second of silence. */
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

let audio: HTMLAudioElement | null = null;
let unlocked = false;
let run = 0;
let finish: (() => void) | null = null;

const element = () => (audio ??= new Audio());
const uri = (s: Sound) => (typeof s === "string" ? s : Asset.fromModule(s).uri);

export async function speak(sounds: Sound[], _: { inSilentMode?: boolean } = {}): Promise<boolean> {
  stopSpeaking();
  const mine = run;
  const a = element();
  for (const s of sounds) {
    if (mine !== run) return false;
    const done = new Promise<void>((resolve, reject) => {
      finish = resolve;
      a.onended = () => resolve();
      a.onerror = () => reject(new Error("couldn't play"));
    });
    done.catch(() => {});
    a.src = uri(s);
    try {
      await a.play(); // Rejects when the browser wants a touch first.
    } catch (e) {
      if (mine !== run) return false;
      throw e;
    }
    unlocked = true;
    await done;
  }
  return mine === run;
}

export function stopSpeaking() {
  run++;
  audio?.pause();
  finish?.();
  finish = null;
}

/** Call once: the first touch anywhere lets the greeting play later by itself. */
export function unlockSpeaker() {
  const touch = () => {
    if (!unlocked && !finish) {
      const a = element();
      a.src = SILENCE;
      a.play().then(() => (unlocked = true), () => {});
    }
    for (const t of ["pointerup", "keydown"]) window.removeEventListener(t, touch, true);
  };
  for (const t of ["pointerup", "keydown"]) window.addEventListener(t, touch, true);
}
