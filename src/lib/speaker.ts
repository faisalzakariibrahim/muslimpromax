/** Plays sounds one after another. Only one thing plays at a time. The website version is in speaker.web.ts. */
import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from "expo-audio";

export type Sound = number | string;
let player: AudioPlayer | null = null;
let run = 0;

/** Resolves true once everything has played, false if it was stopped. Throws if nothing could play. */
export async function speak(sounds: Sound[], { inSilentMode = false } = {}): Promise<boolean> {
  stopSpeaking();
  const mine = run;
  await setAudioModeAsync({ playsInSilentMode: inSilentMode, interruptionMode: inSilentMode ? "mixWithOthers" : "doNotMix" }).catch(() => {});
  for (const s of sounds) {
    if (mine !== run) return false;
    await new Promise<void>((resolve) => {
      const p = createAudioPlayer(typeof s === "string" ? { uri: s } : s);
      player = p;
      finish = resolve;
      p.addListener("playbackStatusUpdate", (st) => {
        if (!st.didJustFinish) return;
        if (player === p) player = null;
        p.remove();
        resolve();
      });
      p.play();
    });
  }
  return mine === run;
}

let finish: (() => void) | null = null;

export function stopSpeaking() {
  run++;
  player?.pause();
  player?.remove();
  player = null;
  finish?.();
  finish = null;
}

/** Phones don't need this; browsers do. */
export function unlockSpeaker() {}
