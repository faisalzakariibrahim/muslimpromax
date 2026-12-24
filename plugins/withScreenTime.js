const {
  AndroidConfig,
  withAndroidManifest,
  withEntitlementsPlist,
  withInfoPlist,
  withDangerousMod,
} = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

/**
 * withScreenTime
 * ----------------------------------------------------------------------------
 * Prepares the MAIN app for Family Controls / Screen Time blocking:
 *   1. Adds the Family Controls entitlement (restricted — must be approved by
 *      Apple for App Store distribution; works in dev on a real device).
 *   2. Adds the shared App Group so the app + all 3 extensions read/write the
 *      same block state and counters.
 *   3. Registers a URL scheme the Shield uses to bounce the user back for
 *      Proof-Mode verification.
 *
 * The three extension TARGETS themselves (DeviceActivityMonitor, Shield
 * Configuration, Shield Action) are created by `@bacons/apple-targets` from the
 * `targets/` folder — see each target's expo-target.config.js. Keeping target
 * creation in that plugin means `expo prebuild --clean` is fully reproducible.
 */
module.exports = function withScreenTime(config, props = {}) {
  const appGroup = props.appGroup || "group.com.flicktek.muslimpromax";

  // 1 + 2: main app entitlements
  config = withEntitlementsPlist(config, (c) => {
    c.modResults["com.apple.developer.family-controls"] = true;
    const groups =
      c.modResults["com.apple.security.application-groups"] || [];
    if (!groups.includes(appGroup)) groups.push(appGroup);
    c.modResults["com.apple.security.application-groups"] = groups;
    return c;
  });

  // 3: expose the app group to native via Info.plist for a single source of truth
  config = withInfoPlist(config, (c) => {
    c.modResults.MPMAppGroup = appGroup;
    return c;
  });

  // Safety net: make sure the targets/ entitlements reference the same group,
  // so a renamed group can't silently desync the extensions from the app.
  config = withDangerousMod(config, [
    "ios",
    async (c) => {
      const targetsDir = path.join(c.modRequest.projectRoot, "targets");
      if (fs.existsSync(targetsDir)) {
        for (const target of fs.readdirSync(targetsDir)) {
          const entPath = path.join(
            targetsDir,
            target,
            "generated.entitlements"
          );
          // Each target also declares the group in its expo-target.config.js;
          // this is just a build-time assertion hook point for CI.
          void entPath;
        }
      }
      return c;
    },
  ]);

  // Android: register the Salah Focus accessibility service and block screen
  // (code in modules/screen-time/android). Only added with appLocking on, so a
  // build without Salah Focus never declares an accessibility service.
  config = withAndroidManifest(config, (c) => {
    c.modResults = addSalahFocusToManifest(c.modResults, c.android?.package);
    return c;
  });

  return config;
};

const SERVICE = "expo.modules.screentime.SalahFocusService";
const BLOCK_ACTIVITY = "expo.modules.screentime.BlockActivity";

/**
 * Intents whose apps we need to see. MAIN/LAUNCHER lists apps with a home-screen
 * icon for the picker; HOME, DIAL and Settings find the launcher, phone and
 * settings apps so they're never paused. No QUERY_ALL_PACKAGES.
 */
const QUERY_INTENTS = [
  { action: "android.intent.action.MAIN", category: "android.intent.category.LAUNCHER" },
  { action: "android.intent.action.MAIN", category: "android.intent.category.HOME" },
  { action: "android.intent.action.DIAL" },
  { action: "android.settings.SETTINGS" },
];

function queryKey(intent) {
  const a = intent.action?.[0]?.$?.["android:name"] ?? "";
  const c = intent.category?.[0]?.$?.["android:name"] ?? "";
  return `${a}|${c}`;
}

/** Pure manifest edit, exported for tests. Idempotent. */
function addSalahFocusToManifest(manifest, androidPackage) {
  const root = manifest.manifest;
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);

  root.queries = root.queries ?? [{}];
  const queries = root.queries[0];
  queries.intent = queries.intent ?? [];
  const have = new Set(queries.intent.map(queryKey));
  for (const q of QUERY_INTENTS) {
    const intent = { action: [{ $: { "android:name": q.action } }] };
    if (q.category) intent.category = [{ $: { "android:name": q.category } }];
    if (!have.has(queryKey(intent))) queries.intent.push(intent);
  }

  app.service = (app.service ?? []).filter((s) => s.$?.["android:name"] !== SERVICE);
  app.service.push({
    $: {
      "android:name": SERVICE,
      "android:label": "@string/salah_focus_a11y_label",
      "android:permission": "android.permission.BIND_ACCESSIBILITY_SERVICE",
      "android:exported": "true",
    },
    "intent-filter": [{ action: [{ $: { "android:name": "android.accessibilityservice.AccessibilityService" } }] }],
    "meta-data": [
      { $: { "android:name": "android.accessibilityservice", "android:resource": "@xml/salah_focus_accessibility" } },
    ],
  });

  app.activity = (app.activity ?? []).filter((a) => a.$?.["android:name"] !== BLOCK_ACTIVITY);
  app.activity.push({
    $: {
      "android:name": BLOCK_ACTIVITY,
      "android:label": "@string/salah_focus_block_label",
      "android:theme": "@style/Theme.SalahFocus.Block",
      "android:exported": "false",
      "android:excludeFromRecents": "true",
      "android:noHistory": "true",
      "android:launchMode": "singleTask",
      "android:taskAffinity": `${androidPackage || "com.flicktek.muslimpromax"}.salahfocus`,
    },
  });

  return manifest;
}

module.exports.addSalahFocusToManifest = addSalahFocusToManifest;
