/**
 * Google Play's "prominent disclosure" for the accessibility service. Play
 * requires it in the app, before the user is sent to Accessibility settings,
 * with an explicit agree action. Keep this copy in step with the service
 * description (modules/screen-time/android/src/main/res/values/strings.xml) and
 * docs/ANDROID_APP_BLOCKING.md.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

/** Bump the version if the copy changes what is accessed or why: everyone sees it again. */
export const DISCLOSURE_KEY = "mpm.a11yDisclosure.v1";

export const DISCLOSURE = {
  title: "Before you turn on Salah Focus",
  intro:
    "To pause the apps you choose during prayer times, MuslimProMax uses Android's Accessibility Service.",
  points: [
    {
      heading: "What it accesses",
      body: "Only which app is open on your screen. It doesn't read what's on the screen, what you type, your messages or anything inside other apps.",
    },
    {
      heading: "Why",
      body: "When one of the apps you chose opens during a prayer window, Salah Focus covers it with a pause screen until the window ends or you mark the prayer done.",
    },
    {
      heading: "What happens to the data",
      body: "Nothing is collected, stored or sent off your phone. The check happens on your device and is forgotten straight away.",
    },
    {
      heading: "You're in control",
      body: "You can turn it off at any time in Settings > Accessibility, or by turning off Salah Focus here.",
    },
  ],
  next: "Next, Android opens Accessibility settings. Find MuslimProMax Salah Focus and switch it on.",
  agree: "Agree and continue",
  decline: "Not now",
} as const;

export async function hasAcceptedDisclosure(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(DISCLOSURE_KEY)) === "accepted";
  } catch {
    return false;
  }
}

/** Only call from the disclosure's "Agree" button. */
export async function acceptDisclosure(): Promise<void> {
  await AsyncStorage.setItem(DISCLOSURE_KEY, "accepted");
}
