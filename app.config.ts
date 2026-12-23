import { ExpoConfig, ConfigContext } from "expo/config";
import switches from "./src/lib/features.json";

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
 *
 * Until `appLocking` is true in src/lib/features.json, all of it stays out of
 * the build, so the app can be sent to the store without that approval.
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
  icon: "./assets/icon/icon.png",
  scheme: "muslimpromax",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSCameraUsageDescription:
        "MuslimProMax uses the camera only in Proof Mode, to check a photo of your prayer spot with AI. We never save the photo.",
      NSLocationWhenInUseUsageDescription:
        "Your location is used to calculate accurate prayer times and the Qibla direction.",
      // The camera and audio libraries mention the microphone, so Apple wants
      // this line even though the app never asks for it.
      NSMicrophoneUsageDescription: "MuslimProMax doesn't use your microphone.",
    },
    ...(switches.appLocking && {
      entitlements: {
        "com.apple.developer.family-controls": true,
        "com.apple.security.application-groups": [APP_GROUP],
      },
    }),
  },
  android: {
    package: BUNDLE_ID,
    // Android has no Screen Time API equivalent; blocking there uses
    // UsageStatsManager + an AccessibilityService (separate milestone).
    adaptiveIcon: {
      foregroundImage: "./assets/icon/android-foreground.png",
      backgroundImage: "./assets/icon/android-background.png",
      monochromeImage: "./assets/icon/android-monochrome.png",
      backgroundColor: "#04251C",
    },
    // Without these, Android may hold a prayer alert back to save battery.
    // Google Play asks you to declare USE_EXACT_ALARM (it's for alarm and
    // calendar style apps).
    permissions: ["android.permission.SCHEDULE_EXACT_ALARM", "android.permission.USE_EXACT_ALARM"],
    blockedPermissions: ["android.permission.RECORD_AUDIO"],
  },
  web: { favicon: "./assets/icon/favicon.png" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-apple-authentication",
    [
      "expo-location",
      { locationAlwaysAndWhenInUsePermission: false, locationAlwaysPermission: false, isIosBackgroundLocationEnabled: false },
    ],
    ["expo-splash-screen", { image: "./assets/icon/splash.png", imageWidth: 170, backgroundColor: "#04251C" }],
    [
      "expo-notifications",
      {
        // Adhan alert sounds (29.5 s; iOS plays at most 30 s). The spoken
        // name alerts are written to Library/Sounds at runtime instead.
        sounds: [
          "./assets/sounds/adhan_qatami.wav",
          "./assets/sounds/adhan_imadi.wav",
          "./assets/sounds/adhan_alafasy_fajr.wav",
        ],
      },
    ],
    [
      "expo-build-properties",
      { ios: { deploymentTarget: "16.4" } },
    ],
    // Builds the three Screen Time extensions from targets/ (monitor, shield
    // config, shield action). Without it they never reach the Xcode project.
    ...(switches.appLocking
      ? ([
          "@bacons/apple-targets",
          ["./plugins/withScreenTime", { appGroup: APP_GROUP, bundleId: BUNDLE_ID, deploymentTarget: "16.4" }],
        ] as [string, [string, object]])
      : []),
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
