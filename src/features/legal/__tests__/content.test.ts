import { PRIVACY, TERMS } from "../content";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "../../../..");
const privacy = PRIVACY.flatMap((s) => s.body).join(" ");

/** Every outside service the code talks to must be named in the privacy page. */
it("names every company the app sends something to", () => {
  const code = [
    ...["verify-prayer", "prayer-voice", "revenuecat-webhook"].map((f) => join(root, "supabase/functions", f, "index.ts")),
    join(root, "src/lib/aladhan.ts"),
  ].map((f) => readFileSync(f, "utf8")).join("\n");
  const services: [RegExp, string][] = [[/api\.anthropic\.com/, "Anthropic"], [/elevenlabs/i, "ElevenLabs"], [/api\.aladhan\.com/, "AlAdhan"], [/RevenueCat/, "RevenueCat"]];
  for (const [used, name] of services) {
    expect(code).toMatch(used);
    expect(privacy).toContain(name);
  }
});

it("covers every server function there is", () => {
  const known = ["prayer-push", "prayer-voice", "revenuecat-webhook", "verify-prayer"];
  expect(readdirSync(join(root, "supabase/functions"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()).toEqual(known);
});

it("tells people how to delete their account and what is not allowed", () => {
  expect(privacy).toMatch(/delete your account/i);
  expect(TERMS.flatMap((s) => s.body).join(" ")).toMatch(/report/i);
});
