/**
 * The mobile app's privacy policy, shown on /privacy so that page can be the
 * Google Play and App Store privacy policy URL.
 *
 * A copy of PRIVACY and UPDATED from src/features/legal/content.ts (the app's
 * own Privacy screen). Keep them identical: tests/appPrivacy.test.ts fails
 * when they drift. Change the app's file first, then paste it here.
 */
export const UPDATED = "24 December 2026";

export type Section = { title: string; body: string[] };

export const PRIVACY: Section[] = [
  {
    title: "The short version",
    body: [
      "We keep what the app needs to work, and nothing for advertising. There are no ads and no tracking, and we don't sell your information.",
      "You can delete your account and everything in it at any time, from the You tab.",
    ],
  },
  {
    title: "What we save",
    body: [
      "Your account: your email address, the name and colour you choose, and when you joined. If you sign in with Apple, we get the name and email Apple shares, which can be a hidden one.",
      "Your prayers: which prayers you logged, when, whether they were on time, and your streak.",
      "Period Pause: the dates you turn it on and off, so your streak is kept. Only you can see this. Your circle never does.",
      "Prayer Circles: the circles you're in, your posts and reactions, the people you hide, and any reports you send us.",
      "Proof Mode: whether a photo passed, how sure the check was, and when. Never the photo.",
      "MuslimProMax Plus: whether you subscribe, which plan, whether you're in the free trial, and when it ends or renews. Never your card or bank details.",
    ],
  },
  {
    title: "Your location, and what stays on your phone",
    body: [
      "Your location. The app uses it to work out prayer times and the direction of the Qibla, and we never save it. Your phone's own map service turns it into a city name.",
      "In rare cases your phone can't work out the times itself, or you ask to compare them. Then your coordinates go to AlAdhan, a prayer times service, without your name or account.",
      "Your tasbih counts, reminder settings and spoken alerts are also kept only on your phone. On Android 10 and later your spoken alerts are added to your phone's notification sounds, so it can play them. Signing out removes them.",
      "If you turn on notifications on the website, we save the address your browser gives us for sending them and the times of your next prayers, up to 35 days ahead. We don't save your location or which prayer each time is for. Turning notifications off or signing out deletes them.",
    ],
  },
  {
    title: "What your circle sees",
    body: [
      "People in your circles see your name, colour, streak, score, and the posts you share there, such as a prayer you prayed on time. They don't see your email, your location or Period Pause.",
      "Anyone with a circle's invite code can join it, so share the code only with people you trust.",
    ],
  },
  {
    title: "Companies that help us run the app",
    body: [
      "Supabase stores your account and app data. Hostinger and Cloudflare serve the website. Google delivers our sign-in emails.",
      "Anthropic checks Proof Mode photos with Claude, its AI. A photo is sent only when you take one in Proof Mode. We don't save it. Anthropic may hold it for a short time under its own rules.",
      "Google Play and Apple's App Store take payment for Plus. RevenueCat manages Plus subscriptions for us: it gets your account number (not your name or email) and the purchase details the store shares, and tells us whether you're subscribed.",
      "ElevenLabs makes the spoken prayer alerts. It receives your name and the words of the alert, so the voice can greet you.",
      "Apple, Google, Mozilla or Microsoft, whichever makes your browser, delivers the website's notifications. We send them empty: your browser fills in your name and the prayer.",
      "These companies may handle information in countries other than yours. They get only what their part needs.",
    ],
  },
  {
    title: "How long we keep it",
    body: [
      "Until you delete your account. Then your account, prayers, pauses, posts and reactions are deleted from our database straight away. Backups can hold copies for a short time before they are replaced.",
      "If you own a circle, it passes to the member who has been in it longest. If nobody else is in it, it's deleted too.",
    ],
  },
  {
    title: "Your choices",
    body: [
      "You can say no to location, camera or notifications and still use the rest of the app.",
      "You can change your alerts, leave a circle, hide or report someone, and delete your account, all inside the app.",
      "Depending on where you live, you may have the right to ask for a copy of your information or to have it corrected.",
    ],
  },
  {
    title: "Children",
    body: ["MuslimProMax is for people aged 13 and over. If you think a younger child has an account, tell us and we'll delete it."],
  },
  {
    title: "Changes",
    body: ["If we change something that matters, we'll update this page and its date, and tell you in the app."],
  },
];
