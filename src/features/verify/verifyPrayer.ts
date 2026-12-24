import { router } from "expo-router";
import { supabase } from "../../lib/supabase";
import { unblockNow } from "../blocking/salahFocus";

/** Proof Mode is part of Plus: the server says so once Plus is enforced there. */
export const PLUS_REQUIRED = "plus_required";

export function openPlusPaywall(reason = "Proof Mode is part of Plus. Try it free for 7 days.") {
  router.push({ pathname: "/paywall", params: { reason } });
}

export type VerifyResult = { passed: boolean; confidence: number; reason: string };

/** Friendly copy for the function's error codes. */
const ERRORS: Record<string, string> = {
  rate_limited: "That's a lot of checks this hour. Take a breath and try again a little later.",
  image_too_large: "That photo is too large. Try again.",
  not_configured: "Proof Mode is offline right now (the AI verifier isn't connected on the server). Use “I prayed” for now.",
  unauthorized: "Please sign in again to use Proof Mode.",
  model_error: "The AI verifier had a hiccup. Try again in a moment.",
  server_error: "Something went wrong on our side. Try again in a moment.",
  plus_required: "Proof Mode is part of MuslimProMax Plus.",
};

/** A verifier failure with a code the screen can act on. */
export class VerifyError extends Error {
  constructor(
    message: string,
    /** Server error code, or "network" when the request never got an answer. */
    public code: string
  ) {
    super(message);
  }
}

/**
 * Proof Mode: send a captured JPEG (base64, no data: prefix) to the
 * verify-prayer Edge Function. On a pass we clear the shield immediately.
 *
 * The image is sent over TLS, analyzed in-memory by Claude on the server, and
 * never stored. Only pass/fail + confidence come back.
 */
export async function verifyPrayerImage(
  imageBase64: string,
  prayerId?: string
): Promise<VerifyResult> {
  const { data, error } = await supabase.functions.invoke("verify-prayer", {
    body: { imageBase64, mediaType: "image/jpeg", prayerId },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    // No HTTP response at all: a real connection problem.
    if (!ctx || typeof (ctx as Response).status !== "number") {
      throw new VerifyError("Couldn't reach the verifier. Check your connection and try again.", "network");
    }
    let code: string | undefined;
    try {
      code = (await ctx.json())?.error;
    } catch {
      /* non-JSON error body */
    }
    if (code === PLUS_REQUIRED) openPlusPaywall();
    throw new VerifyError((code && ERRORS[code]) || "Couldn't verify right now. Try again in a moment.", code ?? `http_${ctx.status}`);
  }
  const result = data as VerifyResult;
  if (result.passed) unblockNow();
  return result;
}
