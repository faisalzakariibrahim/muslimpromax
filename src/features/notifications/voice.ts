/**
 * Prayer voice: personal spoken alerts ("As-salamu alaykum, Faisal. It's time
 * for Dhuhr. Your prayer is waiting."), followed by the adhan.
 *
 * The prayer-voice Edge Function makes five clips from the signed-in person's
 * own profile name, in the voice they picked. They are kept on this device
 * only, under names that change whenever the name or voice changes (phones
 * remember alert sounds by file name).
 *
 *  - App open: the prayer page plays the clip, then the full adhan.
 *  - iPhone and Android alerts: one file, the clip plus the adhan's opening.
 *  - Website alerts and Expo Go can't choose their sound; tapping them opens
 *    the prayer page, which speaks.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";
import type { PrayerName } from "../../lib/prayerTimes";
import { oneAtATime } from "../../lib/oneAtATime";
import { speak, stopSpeaking } from "../../lib/speaker";
import { adhanAlertFor } from "../prayer/adhanAudio";
import type { PrayerSettings } from "../prayer/prayerSettings";
import { clipsSupported, clipUri, hasClip, mixClip, pruneClips, saveClip } from "./clipStore";
import { getNotificationPrefs, VoiceGender } from "./prefs";
import { nameThenAdhan } from "./wav";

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

/** djb2, short and stable: changes the file names when name or voice change. */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

async function readState(): Promise<ClipState | null> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as ClipState) : null;
  } catch {
    return null;
  }
}

/** The signed-in person's own name; "" if they have none, null if signed out. */
export async function profileName(): Promise<string | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from("profiles").select("display_name").eq("id", u.user.id).single();
  return (data?.display_name ?? "").trim();
}

export type VoiceStatus = "ready" | "missing" | "unsupported";

/** Whether this device has clips for the signed-in person's name and voice. */
export async function voiceStatus(): Promise<VoiceStatus> {
  if (!clipsSupported()) return "unsupported";
  const [state, prefs, name] = await Promise.all([readState(), getNotificationPrefs(), profileName()]);
  if (!state || name === null || state.key !== `${prefs.voice}|${name}`) return "missing";
  return (await hasClip(state.files.fajr)) ? "ready" : "missing";
}

const ERRORS: Record<string, string> = {
  not_configured: "The voice service isn't connected on the server yet.",
  rate_limited: "You've changed your voice a lot today. Try again tomorrow.",
  tts_error: "The voice service had a hiccup. Try again in a moment.",
  busy: "The voice service is busy right now. Try again in a minute.",
  voice_unavailable: "This voice isn't available on the server's voice plan yet.",
  unauthorized: "Please sign in again.",
};

async function makeClips(): Promise<boolean> {
  if (!clipsSupported()) return false;
  const [state, prefs, name] = await Promise.all([readState(), getNotificationPrefs(), profileName()]);
  if (name === null) return false;
  const key = `${prefs.voice}|${name}`;
  if (state?.key === key && (await voiceStatus()) === "ready") return true;

  const { data, error } = await supabase.functions.invoke("prayer-voice", { body: { voice: prefs.voice } });
  if (error) {
    let code: string | undefined;
    try {
      code = (await (error as { context?: Response }).context?.json())?.error;
    } catch {}
    throw new Error((code && ERRORS[code]) || "Couldn't prepare your prayer voice. Check your connection.");
  }
  const clips = (data as { clips: Record<PrayerName, string> }).clips;

  const tag = hash(key);
  const files = {} as Record<PrayerName, string>;
  for (const p of PRAYERS) {
    files[p] = `mpm-voice-${tag}-${p}.wav`;
    await saveClip(files[p], clips[p]);
  }
  // Remove clips from an earlier name or voice.
  await pruneClips(Object.values(files));
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify({ key, files } satisfies ClipState));
  return true;
}

/**
 * Make sure clips exist for the current name + voice; fetch them if not.
 * Returns true when clips are ready. Throws with friendly copy on failure.
 *
 * One at a time: launch, setup and settings can all ask at once, and each
 * request uses the voice service. A change made meanwhile gets one more run.
 */
export const ensureVoiceClips = oneAtATime(makeClips);

/** Remove every spoken alert from this device (they say the person's name). */
export async function deleteVoiceClips(): Promise<void> {
  await pruneClips();
  await AsyncStorage.removeItem(STATE_KEY).catch(() => {});
}

/**
 * Alert sound per prayer for the installed app: the greeting, then the opening
 * of the adhan if it is on for that prayer. Null if no clips are ready.
 */
export async function voiceAlerts(settings: PrayerSettings): Promise<Record<PrayerName, string> | null> {
  if ((await voiceStatus()) !== "ready") return null;
  const files = (await readState())?.files;
  if (!files) return null;
  const out = { ...files };
  for (const p of PRAYERS) {
    const adhan = adhanAlertFor(p, settings);
    if (!adhan) continue;
    const both = files[p].replace(/\.wav$/, `-${adhan.replace(/^adhan_/, "")}`);
    if (!(await hasClip(both))) await mixClip(files[p], adhan, both, nameThenAdhan).catch(() => {});
    if (await hasClip(both)) out[p] = both;
  }
  await pruneClips([...Object.values(files), ...Object.values(out)]);
  return out;
}

/** The person's own greeting for a prayer, ready to play, or null. */
export async function greetingFor(prayer: PrayerName): Promise<string | null> {
  if ((await voiceStatus()) !== "ready") return null;
  const f = (await readState())?.files[prayer];
  return f ? clipUri(f) : null;
}

/** The voice's general sample, for before the person has given a name. */
export const previewSample = (gender: VoiceGender) => speak([VOICE_INFO[gender].sample], { inSilentMode: true });

/** Plays the person's own greeting, making it first if needed. */
export async function previewVoice(): Promise<void> {
  await ensureVoiceClips();
  const clip = await greetingFor("dhuhr");
  const { voice } = await getNotificationPrefs();
  await speak([clip ?? VOICE_INFO[voice].sample], { inSilentMode: true });
}

export const stopPreview = stopSpeaking;
