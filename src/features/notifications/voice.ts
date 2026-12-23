/**
 * Prayer voice: personal spoken alerts ("As-salamu alaykum, Faisal. It's time
 * for Dhuhr. Your prayer is waiting.").
 *
 * The prayer-voice Edge Function makes five WAV clips from the user's profile
 * name with the chosen voice. They're saved in Library/Sounds, the folder iOS
 * notification sounds can play from, under names that change whenever the
 * name or voice changes (iOS caches sounds by file name).
 *
 * Expo Go can't play custom notification sounds (it uses its own bundle), so
 * there the alert falls back to the default chime; in-app previews still work.
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from "expo-audio";
import { supabase } from "../../lib/supabase";
import type { PrayerName } from "../../lib/prayerTimes";
import { getNotificationPrefs, VoiceGender } from "./prefs";

const STATE_KEY = "mpm.voiceClips";
const PRAYERS: PrayerName[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

/** Public sample of each voice, for previews before clips exist. */
export const VOICE_INFO: Record<VoiceGender, { name: string; sample: string }> = {
  male: {
    name: "Brian",
    sample: "https://storage.googleapis.com/eleven-public-prod/premade/voices/nPczCjzI2devNBz1zQrb/2dd3e72c-4fd3-42f1-93ea-abc5d4e5aa1d.mp3",
  },
  female: {
    name: "Sarah",
    sample: "https://storage.googleapis.com/eleven-public-prod/premade/voices/EXAVITQu4vr4xnSDxMaL/01a3e33c-6e99-4ee7-8543-ff2216a32186.mp3",
  },
};

type ClipState = { key: string; files: Record<PrayerName, string> };

/** iOS reads notification sounds from <app>/Library/Sounds. */
function soundsDir(): string | null {
  const doc = FileSystem.documentDirectory;
  if (!doc || Platform.OS !== "ios") return null;
  return doc.replace(/Documents\/?$/, "Library/Sounds/");
}

async function readState(): Promise<ClipState | null> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as ClipState) : null;
  } catch {
    return null;
  }
}

/** djb2, short and stable: changes the file names when name/voice change. */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

async function profileName(): Promise<string | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from("profiles").select("display_name").eq("id", u.user.id).single();
  return (data?.display_name ?? "").trim();
}

export type VoiceStatus = "ready" | "missing" | "unsupported";

/** Whether this phone has clips for the current name + voice. */
export async function voiceStatus(): Promise<VoiceStatus> {
  if (!soundsDir()) return "unsupported";
  const [state, prefs, name] = await Promise.all([readState(), getNotificationPrefs(), profileName()]);
  if (!state || name === null || state.key !== `${prefs.voice}|${name}`) return "missing";
  const info = await FileSystem.getInfoAsync(soundsDir()! + state.files.fajr).catch(() => null);
  return info?.exists ? "ready" : "missing";
}

const ERRORS: Record<string, string> = {
  not_configured: "The voice service isn't connected on the server yet.",
  rate_limited: "You've changed your voice a lot today. Try again tomorrow.",
  tts_error: "The voice service had a hiccup. Try again in a moment.",
  busy: "The voice service is busy right now. Try again in a minute.",
  voice_unavailable: "This voice isn't available on the server's voice plan yet.",
  unauthorized: "Please sign in again.",
};

/**
 * Make sure clips exist for the current name + voice; fetch them if not.
 * Returns true when clips are ready. Throws with friendly copy on failure.
 */
let inFlight: Promise<boolean> | null = null;

export function ensureVoiceClips(force = false): Promise<boolean> {
  // One request at a time: launch, onboarding and the settings screen can all
  // ask at once, and each request costs five voice generations.
  if (!inFlight) inFlight = makeClips(force).finally(() => (inFlight = null));
  return inFlight;
}

async function makeClips(force: boolean): Promise<boolean> {
  const dir = soundsDir();
  if (!dir) return false;
  const [state, prefs, name] = await Promise.all([readState(), getNotificationPrefs(), profileName()]);
  if (name === null) return false;
  const key = `${prefs.voice}|${name}`;
  if (!force && state?.key === key && (await voiceStatus()) === "ready") return true;

  const { data, error } = await supabase.functions.invoke("prayer-voice", { body: { voice: prefs.voice } });
  if (error) {
    let code: string | undefined;
    try {
      code = (await (error as { context?: Response }).context?.json())?.error;
    } catch {}
    throw new Error((code && ERRORS[code]) || "Couldn't prepare your prayer voice. Check your connection.");
  }
  const clips = (data as { clips: Record<PrayerName, string> }).clips;

  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const tag = hash(key);
  const files = {} as Record<PrayerName, string>;
  for (const p of PRAYERS) {
    files[p] = `mpm-voice-${tag}-${p}.wav`;
    await FileSystem.writeAsStringAsync(dir + files[p], clips[p], { encoding: FileSystem.EncodingType.Base64 });
  }
  // Remove clips from an earlier name/voice.
  const keep = new Set(Object.values(files));
  for (const f of await FileSystem.readDirectoryAsync(dir).catch(() => [] as string[])) {
    if (f.startsWith("mpm-voice-") && !keep.has(f)) await FileSystem.deleteAsync(dir + f, { idempotent: true });
  }
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify({ key, files } satisfies ClipState));
  return true;
}

/** Remove every spoken alert from this phone (they say the person's name). */
export async function deleteVoiceClips(): Promise<void> {
  const dir = soundsDir();
  if (!dir) return;
  for (const f of await FileSystem.readDirectoryAsync(dir).catch(() => [] as string[])) {
    if (f.startsWith("mpm-voice-")) await FileSystem.deleteAsync(dir + f, { idempotent: true });
  }
}

/** The saved clip file name per prayer, or null if this phone has none ready. */
export async function voiceSounds(): Promise<Record<PrayerName, string> | null> {
  if ((await voiceStatus()) !== "ready") return null;
  return (await readState())?.files ?? null;
}

let player: AudioPlayer | null = null;

/** Play the user's own clip for a prayer if it exists, else the voice sample. */
export async function previewVoice(gender: VoiceGender, prayer: PrayerName = "dhuhr"): Promise<void> {
  await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "mixWithOthers" }).catch(() => {});
  let src = VOICE_INFO[gender].sample;
  const prefs = await getNotificationPrefs();
  const dir = soundsDir();
  if (dir && prefs.voice === gender && (await voiceStatus()) === "ready") {
    const f = (await readState())?.files[prayer];
    if (f) src = dir + f;
  }
  player?.remove();
  player = createAudioPlayer({ uri: src });
  player.play();
}

export function stopPreview() {
  player?.remove();
  player = null;
}
