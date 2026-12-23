import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ALERT_FILE } from "../soundFiles";

const root = join(__dirname, "../../../..");

/** Android refuses to build with any other character in a sound's file name. */
it("names alert sounds the way Android allows, and ships each one", () => {
  const config = readFileSync(join(root, "app.config.ts"), "utf8");
  for (const file of Object.values(ALERT_FILE)) {
    expect(file).toMatch(/^[a-z][a-z0-9_]*\.wav$/);
    expect(existsSync(join(root, "assets/sounds", file))).toBe(true);
    expect(config).toContain(`./assets/sounds/${file}`);
  }
});
