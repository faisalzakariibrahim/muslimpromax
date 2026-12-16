import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import type { MaterialId } from "./tasbih";

/**
 * Tasbih feel: a wooden "tock" per bead (pitched to the bead material), a
 * double click at the 33 markers, a soft tick on undo and a chime when done,
 * each paired with a haptic. Sounds are modelled by
 * scripts/make-tasbih-sounds.py.
 */

/** Several recorded-style takes per material, rotated so counting sounds natural. */
const BEAD: Record<MaterialId, number[]> = {
  olive: [
    require("../../../assets/sounds/bead-olive-1.wav"),
    require("../../../assets/sounds/bead-olive-2.wav"),
    require("../../../assets/sounds/bead-olive-3.wav"),
    require("../../../assets/sounds/bead-olive-4.wav"),
  ],
  amber: [
    require("../../../assets/sounds/bead-amber-1.wav"),
    require("../../../assets/sounds/bead-amber-2.wav"),
    require("../../../assets/sounds/bead-amber-3.wav"),
    require("../../../assets/sounds/bead-amber-4.wav"),
  ],
  green: [
    require("../../../assets/sounds/bead-green-1.wav"),
    require("../../../assets/sounds/bead-green-2.wav"),
    require("../../../assets/sounds/bead-green-3.wav"),
    require("../../../assets/sounds/bead-green-4.wav"),
  ],
  white: [
    require("../../../assets/sounds/bead-white-1.wav"),
    require("../../../assets/sounds/bead-white-2.wav"),
    require("../../../assets/sounds/bead-white-3.wav"),
    require("../../../assets/sounds/bead-white-4.wav"),
  ],
  onyx: [
    require("../../../assets/sounds/bead-onyx-1.wav"),
    require("../../../assets/sounds/bead-onyx-2.wav"),
    require("../../../assets/sounds/bead-onyx-3.wav"),
    require("../../../assets/sounds/bead-onyx-4.wav"),
  ],
};
const MARKER = require("../../../assets/sounds/marker.wav");
const UNDO = require("../../../assets/sounds/undo.wav");
const DONE = require("../../../assets/sounds/done.wav");

export type FeedbackKind = "bead" | "marker" | "undo" | "done";
export type FeedbackPrefs = { sound: boolean; haptics: boolean };

const PREFS_KEY = "mpm.tasbihFeedback";
const DEFAULT_PREFS: FeedbackPrefs = { sound: true, haptics: true };

export async function loadFeedbackPrefs(): Promise<FeedbackPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveFeedbackPrefs(p: FeedbackPrefs): Promise<void> {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(p)).catch(() => {});
}

// --- Audio --------------------------------------------------------------------

/**
 * Two players per sound file. Each player rewinds itself the moment its click
 * ends, so a tap never has to wait for a seek: it just picks an idle player
 * and plays. (Seeking and playing in the same instant is what dropped clicks
 * when counting fast.)
 */
const PER_SOURCE = 2;
type Slot = { player: AudioPlayer; busy: boolean; since: number };
/** Longest sound is ~0.6 s; past this a "busy" player missed its finish event. */
const STALE_MS = 900;
const pools = new Map<number, Slot[]>();
let modeSet = false;
let lastTake = -1;

function poolFor(source: number): Slot[] {
  let slots = pools.get(source);
  if (!slots) {
    slots = Array.from({ length: PER_SOURCE }, () => {
      const slot: Slot = { player: createAudioPlayer(source), busy: false, since: 0 };
      slot.player.addListener("playbackStatusUpdate", (st) => {
        if (st.didJustFinish) {
          slot.player.seekTo(0).finally(() => (slot.busy = false));
        }
      });
      return slot;
    });
    pools.set(source, slots);
  }
  return slots;
}

function play(source: number) {
  try {
    if (!modeSet) {
      modeSet = true;
      // The in-app Sound switch decides, not the ringer switch, so the beads
      // are heard on silent too; turn Sound off in the masjid. Mixes with
      // other audio (e.g. a Qur'an recitation) instead of stopping it.
      setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "mixWithOthers" }).catch(() => {});
    }
    const slots = poolFor(source);
    const now = Date.now();
    const idle = slots.find((s) => !s.busy);
    if (idle) {
      idle.busy = true;
      idle.since = now;
      idle.player.play();
      return;
    }
    const stale = slots.find((s) => now - s.since > STALE_MS);
    if (stale) {
      stale.since = now;
      stale.player.seekTo(0).then(() => stale.player.play()).catch(() => {});
      return;
    }
    // All busy (very fast counting): restart the oldest one from the top.
    const slot = slots[0];
    slot.player.seekTo(0).then(() => slot.player.play()).catch(() => {});
  } catch {
    /* audio is a nicety; never break counting */
  }
}

/** A random take, never the same one twice in a row. */
function beadTake(material: MaterialId): number {
  const takes = BEAD[material];
  let i = Math.floor(Math.random() * takes.length);
  if (i === lastTake) i = (i + 1) % takes.length;
  lastTake = i;
  return takes[i];
}

/** Load the sounds ahead of the first bead so the first tap isn't silent. */
export function preloadSounds(material: MaterialId) {
  [...BEAD[material], MARKER, UNDO, DONE].forEach((s) => poolFor(s));
}

/** Free the players when leaving the Tasbih screen. */
export function releaseSounds() {
  pools.forEach((slots) => slots.forEach((s) => s.player.remove()));
  pools.clear();
}

// --- Haptics -----------------------------------------------------------------

function haptic(kind: FeedbackKind) {
  const h = (f: () => Promise<void>) => f().catch(() => {});
  switch (kind) {
    case "bead":
      return h(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    case "marker":
      h(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
      setTimeout(() => h(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)), 110);
      return;
    case "undo":
      return h(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    case "done":
      return h(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  }
}

export function feedback(kind: FeedbackKind, material: MaterialId, prefs: FeedbackPrefs) {
  if (prefs.haptics) haptic(kind);
  if (prefs.sound) play(kind === "bead" ? beadTake(material) : kind === "marker" ? MARKER : kind === "undo" ? UNDO : DONE);
}
