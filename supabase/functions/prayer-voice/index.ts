// Prayer voice: makes the five spoken prayer alerts for one user, e.g.
// "As-salamu alaykum, Faisal. It's time for Dhuhr. Your prayer is waiting."
//
// The name comes from the caller's own profile (never from the request), so
// this endpoint can't be used to speak arbitrary text. Clips are returned to the
// device as WAV (iOS notification sounds must be WAV/CAF/AIFF, <= 30 s) and are
// not stored on the server.
//
// Secrets (Dashboard -> Edge Functions -> Secrets):
//   ELEVENLABS_API_KEY  - never shipped to the device
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY - injected automatically

import { createClient } from "jsr:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

// ElevenLabs built-in ("premade") voices: usable over the API on every plan.
// Library voices (e.g. Matt, Chantel) need a paid ElevenLabs plan.
const VOICES = {
  male: "nPczCjzI2devNBz1zQrb", // Brian: deep, resonant, comforting
  female: "EXAVITQu4vr4xnSDxMaL", // Sarah: mature, reassuring
} as const;
const MODEL = "eleven_multilingual_v2";
const SAMPLE_RATE = 22050;
/** Each set costs ~375 characters; this caps a user's daily spend. */
const MAX_PER_DAY = 8;

const PRAYERS = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" } as const;
type Prayer = keyof typeof PRAYERS;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Letters, spaces, hyphens and apostrophes only; at most 24 characters. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\s'\-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}

export function line(name: string, prayer: Prayer): string {
  const hello = name ? `As-salamu alaykum, ${name}.` : "As-salamu alaykum.";
  return `${hello} It's time for ${PRAYERS[prayer]}. Your prayer is waiting.`;
}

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

/**
 * One clip at a time (ElevenLabs plans cap parallel requests; the free plan
 * allows 2), retrying with backoff when the account is busy (429).
 */
async function speakAll(key: string, voiceId: string, texts: string[]): Promise<Uint8Array[]> {
  const out: Uint8Array[] = [];
  for (const text of texts) {
    for (let attempt = 0; ; attempt++) {
      try {
        out.push(await speak(key, voiceId, text));
        break;
      } catch (e: any) {
        if (e?.status !== 429 || attempt >= 4) throw e;
        await sleep(800 * 2 ** attempt + Math.random() * 400);
      }
    }
  }
  return out;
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

    const { data: profile } = await admin.from("profiles").select("display_name").eq("id", user.id).single();
    const name = cleanName(profile?.display_name);

    const names = Object.keys(PRAYERS) as Prayer[];
    let audio: Uint8Array[];
    try {
      audio = await speakAll(key, VOICES[gender], names.map((p) => line(name, p)));
    } catch (e: any) {
      console.error("prayer-voice: tts error", e?.status, e?.detail);
      // 402: the ElevenLabs plan doesn't allow this voice over the API.
      const code = e?.status === 402 ? "voice_unavailable" : e?.status === 429 ? "busy" : "tts_error";
      return json({ error: code }, 502);
    }

    await admin.from("voice_generations").insert({ user_id: user.id });

    const clips: Record<string, string> = {};
    names.forEach((p, i) => (clips[p] = encodeBase64(wav(audio[i]))));
    return json({ voice: gender, name, clips });
  } catch (e) {
    console.error("prayer-voice: server error", e);
    return json({ error: "server_error" }, 500);
  }
});
