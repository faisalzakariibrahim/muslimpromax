import { supabase } from "../../lib/supabase";
import { unblockNow } from "../blocking/salahFocus";

export type VerifyResult = { passed: boolean; confidence: number; reason: string };

/** Friendly copy for the function's error codes. */
const ERRORS: Record<string, string> = {
  rate_limited: "That's a lot of checks this hour. Take a breath and try again a little later.",
  image_too_large: "That photo is too large. Try again.",
  not_configured: "Proof Mode isn't set up on the server yet.",
  unauthorized: "Please sign in again to use Proof Mode.",
};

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
    let code: string | undefined;
    try {
      code = (await (error as { context?: Response }).context?.json())?.error;
    } catch {
      /* non-JSON error body */
    }
    throw new Error((code && ERRORS[code]) || "Couldn't verify right now. Try again in a moment.");
  }
  const result = data as VerifyResult;
  if (result.passed) unblockNow();
  return result;
}
