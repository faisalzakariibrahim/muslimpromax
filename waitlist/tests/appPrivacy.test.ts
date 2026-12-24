import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { PRIVACY, UPDATED } from "@/lib/appPrivacy";

// The app's own privacy text lives in the repo root. The site's copy must match it.
const APP = fileURLToPath(new URL("../../src/features/legal/content.ts", import.meta.url));

it.runIf(existsSync(APP))("matches the app's privacy policy (src/features/legal/content.ts)", async () => {
  const app = await import(/* @vite-ignore */ APP);
  expect(PRIVACY).toEqual(app.PRIVACY);
  expect(UPDATED).toBe(app.UPDATED);
});

it("covers what the stores ask about", () => {
  const all = PRIVACY.flatMap((s) => s.body).join(" ");
  for (const word of ["email", "location", "Proof Mode", "Anthropic", "ElevenLabs", "delete your account"]) {
    expect(all).toContain(word);
  }
});
