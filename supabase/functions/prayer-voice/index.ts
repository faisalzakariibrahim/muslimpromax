// Prayer voice: makes the five spoken prayer alerts for one user, e.g.
// "As-salamu alaykum, Faisal. It's time for Dhuhr. Your prayer is waiting."
//
// The name comes from the caller's own profile (never from the request), so
// this endpoint can't be used to speak arbitrary text. Clips are returned to the
// device as WAV (iOS notification sounds must be WAV/CAF/AIFF, <= 30 s). Nothing
// with a name in it is stored here; only the shared half ("It's time for
// Dhuhr…") is kept, so each person costs one short greeting, not five clips.
//
// Secrets (Dashboard -> Edge Functions -> Secrets):
//   ELEVENLABS_API_KEY  - never shipped to the device
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY - injected automatically

import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import { cleanName, greeting, joinPcm, Prayer, PRAYERS, shared } from "./lines.ts";

// ElevenLabs built-in ("premade") voices: usable over the API on every plan.
// Library voices (e.g. Matt, Chantel) need a paid ElevenLabs plan.
const VOICES = {
  male: "nPczCjzI2devNBz1zQrb", // Brian: deep, resonant, comforting
  female: "EXAVITQu4vr4xnSDxMaL", // Sarah: mature, reassuring
} as const;
const MODEL = "eleven_multilingual_v2";
const SAMPLE_RATE = 22050;
/** Each greeting costs ~30 characters; this caps a user's daily spend. */
const MAX_PER_DAY = 8;

/** Private bucket for the shared half. Change the folder when its words or settings change. */
const BUCKET = "voice-lines";
const FOLDER = "v1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** 16-bit mono PCM -> WAV. */
function wav(pcm: Uint8Array, rate = SAMPLE_RATE): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

async function speak(key: string, voiceId: string, text: string): Promise<Uint8Array> {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=pcm_${SAMPLE_RATE}`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/pcm" },
    body: JSON.stringify({
      text,
      model_id: MODEL,
      voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0.1, use_speaker_boost: true },
    }),
  });
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 300);
    throw Object.assign(new Error(`tts ${r.status}`), { status: r.status, detail });
  }
  return new Uint8Array(await r.arrayBuffer());
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** Tries again, waiting longer each time, when the account is busy (429). */
async function speakRetry(key: string, voiceId: string, text: string): Promise<Uint8Array> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await speak(key, voiceId, text);
    } catch (e: any) {
      if (e?.status !== 429 || attempt >= 4) throw e;
      await sleep(800 * 2 ** attempt + Math.random() * 400);
    }
  }
}

/** The shared half for one prayer: from storage, or recorded now and kept. */
async function sharedLine(admin: SupabaseClient, key: string, gender: keyof typeof VOICES, p: Prayer): Promise<Uint8Array> {
  const path = `${FOLDER}/${gender}/${p}.pcm`;
  const { data } = await admin.storage.from(BUCKET).download(path);
  if (data) return new Uint8Array(await data.arrayBuffer());
  const pcm = await speakRetry(key, VOICES[gender], shared(p));
  const { error } = await admin.storage.from(BUCKET).upload(path, pcm, { contentType: "application/octet-stream", upsert: true });
  if (error) console.error("prayer-voice: couldn't keep a shared line", error.message);
  return pcm;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "unauthorized" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const {
      data: { user },
    } = await admin.auth.getUser(token);
    if (!user) return json({ error: "unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const gender = body?.voice === "female" ? "female" : "male";

    const key = Deno.env.get("ELEVENLABS_API_KEY");
    if (!key) {
      console.error("prayer-voice: ELEVENLABS_API_KEY is not set");
      return json({ error: "not_configured" }, 503);
    }

    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { count } = await admin
      .from("voice_generations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_DAY) return json({ error: "rate_limited" }, 429);

    // Count this request before spending anything, so parallel requests can't
    // all pass the check above. Given back below if nothing was made.
    const { data: slot } = await admin.from("voice_generations").insert({ user_id: user.id }).select("id").single();
    const release = () => (slot ? admin.from("voice_generations").delete().eq("id", slot.id) : Promise.resolve());

    const { data: profile } = await admin.from("profiles").select("display_name").eq("id", user.id).single();
    const name = cleanName(profile?.display_name);

    const names = Object.keys(PRAYERS) as Prayer[];
    const audio: Uint8Array[] = [];
    try {
      const hello = await speakRetry(key, VOICES[gender], greeting(name));
      // One at a time: ElevenLabs plans cap parallel requests.
      for (const p of names) audio.push(joinPcm([hello, await sharedLine(admin, key, gender, p)], 0.3, SAMPLE_RATE));
    } catch (e: any) {
      console.error("prayer-voice: tts error", e?.status, e?.detail);
      // 402: the ElevenLabs plan doesn't allow this voice over the API.
      const code = e?.status === 402 ? "voice_unavailable" : e?.status === 429 ? "busy" : "tts_error";
      await release();
      return json({ error: code }, 502);
    }

    const clips: Record<string, string> = {};
    names.forEach((p, i) => (clips[p] = encodeBase64(wav(audio[i]))));
    return json({ voice: gender, name, clips });
  } catch (e) {
    console.error("prayer-voice: server error", e);
    return json({ error: "server_error" }, 500);
  }
});
