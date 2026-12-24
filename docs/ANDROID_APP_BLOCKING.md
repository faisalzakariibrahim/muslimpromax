# Salah Focus on Android: real app blocking

Salah Focus pauses the apps a person picks during each prayer window. On the
iPhone it uses Apple's Screen Time. On Android it uses an **AccessibilityService**
that only watches which app comes to the front. This page covers how it works,
what Google Play needs from you before it will approve the app, and how to test
it on a phone.

## How it works

| Piece | Where |
| --- | --- |
| Accessibility service: hears "a different app came to the front", nothing else | `modules/screen-time/android/.../SalahFocusService.kt` |
| Block screen: "Time for Dhuhr", minutes left, **I prayed, unlock** (Honor mode), **Open MuslimProMax**, **Go home** | `.../BlockActivity.kt` |
| The decision "is this app paused now?" (plain Kotlin, unit tested) | `.../BlockRules.kt`, tests in `android/src/test` |
| Schedule, chosen apps, mode, counters (SharedPreferences, on the phone only) | `.../FocusStore.kt` |
| App list for the picker (apps with a home-screen icon, small PNG icons) | `.../SystemApps.kt` |
| JS module API (same as iOS, plus the app list and selection) | `modules/screen-time/index.ts` + `ScreenTimeModule.kt` |
| Manifest entries (service, block screen, `<queries>`) | `plugins/withScreenTime.js`, added only when `appLocking` is on |
| Google Play disclosure screen | `src/features/blocking/AndroidDisclosure.tsx`, copy in `disclosure.ts` |
| App picker | `src/features/blocking/AppPicker.tsx` |
| Orchestration (both platforms) | `src/features/blocking/salahFocus.ts`, UI in `app/(tabs)/focus.tsx` |

- **What the service can see:** the package name of the app in front. It does
  not read the screen (`canRetrieveWindowContent="false"`), what's typed, or
  anything inside other apps, and it stores or sends nothing.
- **Never paused:** MuslimProMax itself, every launcher, the phone/dialer and
  in-call screens, contacts, the default SMS app and common messaging apps,
  Settings, the permission and package-installer screens, emergency and cell
  broadcast apps, system UI and keyboards. The phone's own default launcher,
  dialer, SMS app and keyboards are found at runtime. So a person can always
  call, text, or switch the service off.
- **Schedule:** when the person taps **Arm**, the app saves today's and
  tomorrow's five windows with exact times. It re-arms on every launch (only if
  the person armed it). If the app isn't opened for days, the service repeats
  the last day's times daily, as the iPhone's repeating schedule does.
- **Unlock:** Honor mode shows **I prayed, unlock**. It unlocks every paused app
  for the rest of that window and credits the prayer the next time the app
  opens (same counters and "prayed pending" flag as iOS). In Proof mode,
  **Open MuslimProMax** opens the photo check (`muslimpromax://verify`). A
  verified photo unlocks the rest of the window.
- **Brick Mode** (Plus) pauses every app with a home-screen icon, except the
  ones that are never paused, until it's switched off in the app.
- **No QUERY_ALL_PACKAGES.** The manifest declares `<queries>` for
  MAIN/LAUNCHER (the picker), MAIN/HOME, DIAL and Settings (to find the apps
  that must never be paused).
- **"Minutes in blocked apps"** stays 0 on Android: measuring it would need
  Usage Access, which this feature doesn't ask for.

## Turning it on in a build

Salah Focus is behind `appLocking` in `src/lib/features.json`. That one switch
also adds the iPhone's Family Controls entitlement and Screen Time extensions.
While it is `false`, the Android build declares **no** accessibility service,
so Play asks for no declaration. The Kotlin classes are compiled in but inert.

> If you want Android blocking to ship before Apple approves Family Controls,
> add a separate switch (for example `appLockingAndroid`) and use it for the
> `withScreenTime` plugin entry and the Focus tab on Android.

## Google Play: what you must submit

Play only approves apps that use the AccessibilityService API for something
other than disability support if they do **all** of the following. Without
them, the app is rejected or removed.

1. **In-app prominent disclosure with consent.** This is built. Before Android
   opens Accessibility settings, the Focus tab shows a full screen titled
   "Before you turn on Salah Focus". It says what is accessed, why, and that
   nothing leaves the phone. It has an **Agree and continue** button and a
   **Not now** button. Nothing happens until the person taps Agree. Tapping
   **Allow** again shows the screen again.
2. **`isAccessibilityTool="false"`.** This is set in
   `res/xml/salah_focus_accessibility.xml`. Never change it to true: it's only
   for apps built for people with disabilities.
3. **Say it in the store listing.** Add this paragraph to the full
   description:

   > **Salah Focus (Plus) uses Android's Accessibility Service.** When you turn
   > on Salah Focus, MuslimProMax uses the Accessibility Service API to see
   > which app is open, so it can pause the apps you chose during prayer times.
   > It doesn't read your screen or what you type, and nothing is collected or
   > sent off your phone. It is optional, and you can turn it off at any time
   > in Settings > Accessibility.

4. **Fill in the Accessibility API declaration.** In Play Console, go to
   *App content > Sensitive app permissions > Accessibility API*. Use these
   answers:

   - **Is your app an accessibility tool?** No.
   - **Describe the feature that uses the API:**

     > Salah Focus is an optional, paid feature that helps users pray on time.
     > The user picks distracting apps in MuslimProMax and arms the feature.
     > During each of the five daily prayer windows, worked out on the device
     > from their location, MuslimProMax's AccessibilityService listens only
     > for TYPE_WINDOW_STATE_CHANGED events to learn the package name of the
     > app that came to the foreground. If it is one of the apps the user
     > chose and a prayer window is open, the app shows a full-screen pause
     > screen with the prayer name and the minutes left. From there the user
     > can go home, open MuslimProMax, or (in Honor mode) mark the prayer done
     > to unlock. The service cannot retrieve window content
     > (canRetrieveWindowContent=false), performs no gestures, and never reads
     > text, input or other apps' content. Phone, messages, settings and
     > emergency apps are never paused. Users switch the service on themselves
     > after an in-app disclosure, and can switch it off at any time.

   - **What user data do you collect and/or share using the API?** None.
     The foreground app's package name is checked on the device and is not
     stored, logged or sent. The list of chosen apps stays in the app's
     private storage on the phone.
   - **Video link:** an unlisted YouTube link to the video below.

5. **Data safety form.** Nothing from this feature leaves the device, so it
   adds nothing to "data collected" or "data shared". Your privacy policy
   should still describe it. You can reuse the store-listing paragraph above.

### Script for the demo video (about 60 to 90 seconds)

Record on a real Android phone with the release (or internal-testing) build.
Use screen recording with captions or a voice-over. Play needs to see each of
the steps below.

1. **Open the app** from the home screen. (Caption: "MuslimProMax, opened from
   the home screen.")
2. **Go to Salah Focus:** Tools > Salah Focus. Show the "App blocking: Turn on
   in Accessibility settings" row.
3. **Trigger the disclosure:** tap **Allow**. The disclosure screen appears.
   **Scroll slowly** so every line can be read. (Caption: "Before anything is
   switched on, we explain what the Accessibility Service accesses and why.")
4. **Decline first:** tap **Not now**. You're back on Salah Focus, and the
   service is still off. Tap **Allow** again to show the disclosure comes back.
   (Caption: "If the user declines, nothing is turned on. The disclosure shows
   again next time.")
5. **Consent:** tap **Agree and continue**. Android's Accessibility settings
   open. Tap *Installed apps* (or *Downloaded apps*) > *MuslimProMax Salah
   Focus*. Turn it on and confirm Android's dialog. Go back to the app. The row
   now reads "On · only sees which app is open".
6. **Pick apps:** tap **Blocked apps** and choose one app (for example YouTube),
   then tap **Save**.
7. **Core feature:** tap **Arm for today**. To show it without waiting for a
   real prayer time, record during a prayer window, or use a test build with a
   short window that starts now. Open the chosen app: the pause screen
   ("Time for Asr, 18 minutes left") covers it. Tap **Go home**. Open
   Settings or the Phone app to show they're never paused. (Caption: "During
   prayer times, only the apps the user chose are paused. The service only
   checks which app is open.")
8. *(Optional)* Show Honor mode's **I prayed, unlock** reopening the app.

## Testing on a device

Native code can't be built in the cloud sandbox where this was written, so the
first real build is an EAS build.

1. Set `"appLocking": true` in `src/lib/features.json` on a test branch (see
   the note above about iOS).
2. Build: `eas build -p android --profile preview`, or use the profile the
   Android setup uses. Install it on a phone running Android 8 or later.
3. **If you install the APK directly instead of from Play:** Android 13 and
   later block accessibility for sideloaded apps ("Restricted setting"). Go to
   Settings > Apps > MuslimProMax > ⋮ > **Allow restricted settings**, then
   switch the service on. Installs from Play (including internal testing)
   don't need this.
4. Check each of these:
   - [ ] Tapping **Allow** shows the disclosure. **Not now** changes nothing.
     **Agree** opens Accessibility settings.
   - [ ] After you switch the service on and come back, the row says "On".
   - [ ] The picker lists your apps with icons. Phone, Messages, Settings and
     MuslimProMax aren't in it. Search works. Save shows the count.
   - [ ] Arm, then open a chosen app inside a window: the pause screen appears
     within about a second. The minutes left count down.
   - [ ] **Go home** goes home. Back also goes home. Neither lands in the
     paused app.
   - [ ] Honor mode: **I prayed, unlock** reopens the app, and the app stays
     open until the window ends. In MuslimProMax, the prayer is credited and
     "resisted" goes up.
   - [ ] Proof mode: **Open MuslimProMax** opens the photo check. A verified
     photo unlocks the window.
   - [ ] An app that's already open when a window starts is covered within a
     second or two of the start.
   - [ ] Apps that aren't chosen, the launcher, Phone, Messages, Settings and
     the keyboard are never covered.
   - [ ] Brick Mode covers every app with an icon except those. Turning it off
     in MuslimProMax ends it.
   - [ ] Force-stop MuslimProMax (or reboot): blocking still works. Android
     restarts accessibility services.
   - [ ] Turn off scheduled focus: nothing is covered any more.
   - [ ] TalkBack reads the disclosure, the picker rows (as checkboxes) and the
     pause screen's buttons.
5. **Phone makers' battery savers** (Xiaomi, Oppo, Huawei and others) can stop
   accessibility services. If blocking stops after a while on those phones,
   set MuslimProMax's battery usage to "Unrestricted".

## Verified so far, and what isn't

- **Verified here:** `BlockRules.kt` compiles with kotlinc 2.1 and its JVM tests
  pass. The TypeScript mirror and the JS orchestration, selection and
  disclosure logic pass Jest. `tsc` passes. `expo config --type introspect`
  with `appLocking` on produces the service, block screen and `<queries>`
  entries, and leaves the iOS entitlements unchanged.
- **Not verified:** the rest of the Kotlin (module, service, block screen,
  app list) hasn't been compiled against the Android SDK. The Android SDK
  isn't available in the sandbox. Everything on a device is untested too.
  The first EAS build and the checklist above are the real test.
