import { ExpoConfig, ConfigContext } from "expo/config";

/**
 * MuslimProMax — bare/prebuild Expo config.
 *
 * The Screen Time blocking moat requires native iOS app-extension targets
 * (DeviceActivityMonitor + Shield) and the Family Controls entitlement, which
 * ONLY exist in the native project. The `withScreenTime` config plugin injects
 * all of that at prebuild time so `expo prebuild` regenerates it deterministically
 * and we never hand-edit the Xcode project.
 *
 * Family Controls (Distribution) is a restricted entitlement: request it from
 * Apple at https://developer.apple.com/contact/request/family-controls-distribution
 * BEFORE you try to ship. Development works on a real device without approval.
 */
const BUNDLE_ID = "com.flicktek.muslimpromax";
const APP_GROUP = "group.com.flicktek.muslimpromax";
/** EAS project (expo.dev/accounts/faisalzakariibrahim/projects/muslimpromax). Not a secret. */
const EAS_PROJECT_ID = "bffb7177-6fae-4930-8a0a-1e7ad37debf8";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "MuslimProMax",
  slug: "muslimpromax",
  owner: "faisalzakariibrahim",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "muslimpromax",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSCameraUsageDescription:
        "MuslimProMax uses the camera only to confirm you prayed when you choose Proof Mode. Images are analyzed and never stored.",
      NSLocationWhenInUseUsageDescription:
        "Your location is used to calculate accurate prayer times and the Qibla direction.",
      NSLocationAlwaysAndWhenInUseUsageDescription:
        "Background location lets prayer times and Salah Focus follow you as you travel.",
      UIBackgroundModes: ["audio", "fetch", "remote-notification"],
    },
    entitlements: {
      "com.apple.developer.family-controls": true,
      "com.apple.security.application-groups": [APP_GROUP],
    },
  },
  android: {
    package: BUNDLE_ID,
    // Android has no Screen Time API equivalent; blocking there uses
    // UsageStatsManager + an AccessibilityService (separate milestone).
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-apple-authentication",
    "expo-location",
    [
      "expo-notifications",
      {
        // Adhan alert sounds (29.5 s; iOS plays at most 30 s). The spoken
        // name alerts are written to Library/Sounds at runtime instead.
        sounds: [
          "./assets/sounds/adhan-qatami.wav",
          "./assets/sounds/adhan-imadi.wav",
          "./assets/sounds/adhan-alafasy-fajr.wav",
        ],
      },
    ],
    [
      "expo-build-properties",
      { ios: { deploymentTarget: "16.4" } },
    ],
    // Builds the three Screen Time extensions from targets/ (monitor, shield
    // config, shield action). Without it they never reach the Xcode project.
    "@bacons/apple-targets",
    [
      "./plugins/withScreenTime",
      {
        appGroup: APP_GROUP,
        bundleId: BUNDLE_ID,
        deploymentTarget: "16.4",
      },
    ],
  ],
  extra: {
    appGroup: APP_GROUP,
    // Public, anon Supabase values are safe in the client. The service-role
    // key and ANTHROPIC_API_KEY live ONLY in Supabase Edge Function secrets.
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    router: { origin: false },
    eas: { projectId: process.env.EAS_PROJECT_ID || EAS_PROJECT_ID },
  },
});
