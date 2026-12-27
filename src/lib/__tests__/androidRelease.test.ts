/**
 * Guards the Android release setup (app.config.ts + eas.json): the things a
 * Play Console review or an EAS build would otherwise catch days later.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import makeConfig from "../../../app.config";

const root = join(__dirname, "../../..");
const config = makeConfig({ config: {} } as Parameters<typeof makeConfig>[0]);
const android = config.android!;
const eas = JSON.parse(readFileSync(join(root, "eas.json"), "utf8"));

it("uses the same app id on Android as on iPhone", () => {
  expect(android.package).toBe(config.ios!.bundleIdentifier);
  expect(android.package).toMatch(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
});

it("ships the adaptive icon files it names", () => {
  const icon = android.adaptiveIcon!;
  for (const f of [icon.foregroundImage, icon.backgroundImage, icon.monochromeImage]) expect(existsSync(join(root, f!))).toBe(true);
});

it("asks for exact alarms the way Google Play allows, and nothing it doesn't use", () => {
  expect(android.permissions).toContain("android.permission.SCHEDULE_EXACT_ALARM");
  // Google Play reviews USE_EXACT_ALARM and keeps it for alarm-clock / calendar apps.
  expect(android.permissions).not.toContain("android.permission.USE_EXACT_ALARM");
  expect(android.blockedPermissions).toEqual(
    expect.arrayContaining([
      "android.permission.USE_EXACT_ALARM",
      "android.permission.RECORD_AUDIO",
      "android.permission.ACCESS_BACKGROUND_LOCATION",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ])
  );
  for (const p of android.permissions ?? []) expect(android.blockedPermissions).not.toContain(p);
});

it("builds an APK to side-load and an app bundle for Google Play", () => {
  expect(eas.build.development.developmentClient).toBe(true);
  expect(eas.build.development.android.buildType).toBe("apk");
  expect(eas.build.preview.android.buildType).toBe("apk");
  expect(eas.build.production.android.buildType).toBe("app-bundle");
  expect(eas.build.production.autoIncrement).toBe(true);
  expect(eas.cli.appVersionSource).toBe("remote");
});

it("submits to internal testing without a key file in the repo", () => {
  const submit = eas.submit.production.android;
  expect(submit.track).toBe("internal");
  // Read from the environment (or the key stored on EAS when unset), never a committed path.
  expect(submit.serviceAccountKeyPath).toMatch(/^\$[A-Z_]+$/);
  const ignore = readFileSync(join(root, ".gitignore"), "utf8");
  expect(ignore).toContain("/secrets/");
  expect(ignore).toContain("*service-account*.json");
});

it("gives Android notifications a white status-bar icon", () => {
  const plugin = (config.plugins ?? []).find((p) => Array.isArray(p) && p[0] === "expo-notifications") as [string, { icon?: string }];
  expect(plugin[1].icon).toBeDefined();
  expect(existsSync(join(root, plugin[1].icon!))).toBe(true);
});
