# Android release: from this repo to Google Play internal testing

This is the owner's checklist. Everything in the repo is already set up; the
steps below need your accounts, so only you can do them. Do them in order.

App id: `com.flicktek.muslimpromax` (same as iPhone). It can never change once
the app is on Google Play.

---

## 0. What the repo already does

| Piece | Where |
| --- | --- |
| Package id, adaptive icon (foreground, background, themed/monochrome), splash | `app.config.ts`, `assets/icon/` |
| White status-bar notification icon | `assets/icon/notification-icon.png` (expo-notifications plugin) |
| Adhan alert sounds bundled as Android `res/raw` | expo-notifications plugin `sounds` |
| One notification channel per sound (Android plays the channel's sound) | `src/features/notifications/channels.ts`, `prayerNotifications.ts` |
| Spoken-name alerts on Android 10+ | `modules/alert-sounds` (see "How alerts sound on Android" below) |
| Exact-minute alerts ("Alarms & reminders") | `SCHEDULE_EXACT_ALARM` + More > Reminders > "Alert on the exact minute" |
| Build profiles | `eas.json`: `development` (dev client APK), `preview` (APK to side-load), `production` (AAB, version code goes up by itself) |
| Submit to the internal track | `eas.json` `submit.production.android` |
| iPhone-only features stay off on Android | Screen Time module returns "not supported" off iOS; Apple sign-in is only shown on iOS |

Version codes are kept on EAS's servers (`"appVersionSource": "remote"`), so
there is no `versionCode` in `app.config.ts`. Each production build adds 1.
Change the visible version (`version: "0.1.0"`) in `app.config.ts` when you want.

### Permissions the Android app asks for

| Permission | Why | Asked when |
| --- | --- | --- |
| Notifications (`POST_NOTIFICATIONS`) | Prayer alerts | Onboarding |
| Location, coarse + fine (foreground only) | Prayer times and Qibla | Onboarding |
| Camera | Proof Mode photo | When Proof Mode opens |
| Alarms & reminders (`SCHEDULE_EXACT_ALARM`) | Alerts on the exact minute; without it Android may hold them back several minutes | Optional switch in More > Reminders |
| `RECEIVE_BOOT_COMPLETED`, `VIBRATE`, `INTERNET` | Keep alerts after a restart, vibrate, network | Never (normal permissions) |

Blocked on purpose (`blockedPermissions`): `RECORD_AUDIO`, `USE_EXACT_ALARM`,
`READ/WRITE_EXTERNAL_STORAGE`, `ACCESS_BACKGROUND_LOCATION`.

`USE_EXACT_ALARM` is not used because Google Play only allows it for alarm-clock
and calendar apps and reviews every app that declares it. If you later want
alerts exact with no switch, you can add it back and fill in the Play Console
declaration, but expect Google to question it.

`SYSTEM_ALERT_WINDOW` is still in the manifest (Expo's template adds it). It is
left alone because Android app blocking (Salah Focus) may need to draw over
other apps. If that feature doesn't use it, add it to `blockedPermissions`.

### How alerts sound on Android

- **Adhan** and **Chime**: bundled sounds on their own channels. Work on every
  Android version.
- **Name + adhan**: the person's greeting is made on the server (ElevenLabs),
  saved on the phone, joined with the opening of the adhan, and added to the
  phone's notification sounds in `Notifications/MuslimProMax/` (Android plays
  channel sounds from its own process, which can't read the app's private
  files). Each greeting gets its own channel, because Android never lets a
  channel's sound change. Android 10+ only; older phones and any failure fall
  back to the adhan.
- **App open**: the prayer page opens and plays the greeting, then the full
  adhan, and the notification stays silent so the two don't talk over each other.
- **Tapping an alert** opens the prayer page, which plays the greeting and adhan.
- Signing out deletes the greetings and their channels.

People can change each channel's sound or turn it off in Android settings
(Settings > Apps > MuslimProMax > Notifications). That's normal on Android.

---

## 1. Expo account and EAS CLI (on your computer)

```sh
npm install -g eas-cli
eas login                       # the faisalzakariibrahim account (owner in app.config.ts)
cd muslimpromax && npm ci
eas whoami
```

The EAS project id is already in `app.config.ts`.

## 2. A test build on your own phone (APK, no Play Store)

```sh
eas build -p android --profile preview
```

- The first time, EAS asks to **generate an Android keystore**. Say yes. EAS
  keeps it. Download a backup (`eas credentials -p android` > Download) and
  keep it somewhere safe and private. It is not in git (`*.jks`, `*.keystore`
  are ignored).
- When the build is done, open the link on your Android phone, download the
  APK and install it (allow "install unknown apps" for your browser once).
- For day-to-day development use `--profile development` instead: it builds the
  dev client, and then `npx expo start` loads your code into it.

What to check on the phone (the native parts nobody could test in the cloud sandbox):

1. Onboarding: notifications, location and the camera prompt.
2. Email sign-in: the emailed link opens the app (`muslimpromax://auth-callback`
   must be in Supabase > Authentication > URL Configuration > Redirect URLs).
3. More > Reminders: the "Alert on the exact minute" row appears on Android 14+,
   opens Android's "Alarms & reminders" page, and disappears once you allow it.
4. Prayer alert sound > Adhan: a test alert plays the adhan. Then Name + adhan:
   "Ready…", and alerts say your name, then the adhan.
5. Settings > Apps > MuslimProMax > Notifications shows "Prayer times",
   "Adhan · …" and "… · your greeting" channels.
6. Proof Mode: takes a photo and gets a verdict.
7. The status-bar alert icon is the white mosque, not a white square.

## 3. Create the app in Play Console

Play Console > **Create app**:

- App name: **MuslimProMax**
- Default language: **English (United States) – en-US**
- App or game: **App**
- Free or paid: **Free** (Plus will be an in-app subscription; a free app can
  sell subscriptions, but a free app can never be changed to paid)
- Accept the declarations.

Then **Dashboard > Set up your app** and finish each item:

### App access
All features need sign-in, and sign-in is a link or code sent by email, which
a Google reviewer can't receive in your inbox. Give them a way in: create an
email inbox just for reviewers (for example a new Gmail), sign in once on your
phone to make the account, and in **App access** choose "All or some
functionality is restricted" and give the reviewer that inbox's address and
password with the steps: "Enter this email on the sign-in screen, open the
email we send, tap the link or type the code."

### Ads
**No**, the app has no ads.

### Content rating (IARC questionnaire)
- Category: **Reference, News, or Educational** (or "All other app types").
- Violence, sexual content, language, drugs, gambling: **No** to all.
- **Users can interact or exchange content: Yes.** Circles are private,
  invite-only groups where members see each other's display name, colour
  mark, prayer check-ins and preset reactions. There is no free chat. Members
  can report and block (built in).
- Shares the user's location with other users: **No**.
- Digital purchases: **Yes** once Plus is on sale.
Expect an "Everyone"/"PEGI 3"-type rating, possibly with "Users Interact".

### Target audience and content
Choose **13 and over** (13–15, 16–17, 18+). Do not pick under-13 ages: that
puts the app under the Families policy. "Appeals to children": **No**.

### News app / Government app / Financial features
**No** / **No** / **None**.

### Health apps declaration
The app is a prayer tracker, not a health app. It does store Period Pause
dates (so a streak isn't broken during menstruation). If the form asks about
menstrual or reproductive health features, tick it to be safe; otherwise pick
"My app does not have any health features".

### Privacy policy
`https://muslimpromax.app/privacy` (the website must be live at that address
before you submit; the app links it at the bottom of More).

### Data safety
Answers based on what the code actually sends (Supabase tables in
`supabase/migrations`, Edge Functions in `supabase/functions`, and the two
outside services the app calls). Update this when payments (RevenueCat) ship.

**Overview questions**
- Does your app collect or share any of the required user data types? **Yes**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS only)
- Do you provide a way for users to request that their data is deleted? **Yes**
  - In the app: at the bottom of More, "Delete my account"
  - Web link (required): `https://muslimpromax.app/delete-account`

**Data types** (for each: collected = yes, shared = no unless stated)

| Data type | Collected for | Required? | Notes |
| --- | --- | --- | --- |
| Personal info > **Email address** | Account management, App functionality | Required | Supabase Auth sign-in |
| Personal info > **Name** | App functionality | Required | Display name shown to circle members; also sent to ElevenLabs (a service provider) to make the spoken greeting |
| Personal info > **Religious or political beliefs** | App functionality | Required | Prayer log and streak imply religious practice |
| Health and fitness > **Health info** | App functionality | Optional | Period Pause dates (`streak_pauses`) |
| Location > **Approximate** and **Precise** location | App functionality | Optional | Prayer times are worked out on the phone. Coordinates leave the phone only to the free AlAdhan prayer-times API (api.aladhan.com) as a fallback/check, and to Android's geocoder for the city name. Not stored on our servers. Tick "processed ephemerally". AlAdhan is an independent service, so to be careful also answer **Shared: Yes** for location. |
| Photos and videos > **Photos** | App functionality | Optional | Proof Mode photo, sent to our server and to Anthropic (Claude) for a pass/fail check. Never stored. Tick "processed ephemerally". |
| App activity > **Other user-generated content** | App functionality | Optional | Circle posts and reactions, member reports (with an optional note) |
| App activity > **Other actions** | App functionality | Required | Prayer check-ins (on time / late), Proof Mode result (pass/fail, confidence; not the photo) |

Not collected: phone number, contacts, messages, audio (the spoken greeting is
made on our server and kept only on the phone), files, calendar, web history,
device IDs, crash logs, diagnostics, financial info (until payments ship).
No data is used for advertising or analytics, and nothing is sold.

Service providers (Supabase for the database and auth, Anthropic for Proof
Mode, ElevenLabs for the voice) process data on our behalf, which Google does
not count as "sharing".

When RevenueCat goes in, add: **Financial info > Purchase history** (collected,
App functionality) and **Device or other IDs** (RevenueCat's anonymous app user
id), both not shared.

### Store listing
Short description (80 chars), full description, app icon 512×512
(`public/icon-512.png`), a feature graphic 1024×500, and at least 2 phone
screenshots. The `marketing/` folder may have material to start from.

## 4. The first upload is manual

Google's API (which `eas submit` uses) can't create an app's very first
release. Do this once:

```sh
eas build -p android --profile production
```

Download the `.aab` from the build page, then in Play Console:
**Testing > Internal testing > Create new release** > upload the `.aab` > let
Google manage the app signing key (Play App Signing, recommended) > name the
release > **Save** > **Review release** > **Start rollout to Internal testing**.

### Add testers
**Internal testing > Testers**: create an email list (up to 100 Google
accounts), save, and copy the **opt-in link**. Each tester opens it on their
Android phone, accepts, then installs from the Play Store link. Internal
testing releases are available within minutes and need no full review.

Note: new personal developer accounts must run a **closed test with at least
12 testers for 14 days** before Google allows a production release. Internal
testing doesn't count toward that, so start a closed test early if you want to
launch soon.

## 5. Let `eas submit` upload the next builds

1. **Google Cloud service account** (follow https://expo.fyi/creating-google-service-account):
   - Google Cloud Console > select or create a project > **IAM & Admin >
     Service Accounts > Create service account** (any name, no roles needed).
   - Open it > **Keys > Add key > Create new key > JSON**. A file downloads.
     This file is a password. Never commit it, paste it in chat or email it.
   - Enable the **Google Play Android Developer API** for that project.
   - Play Console > **Users and permissions > Invite new users** > the service
     account's email > App permissions: MuslimProMax > give "Release to testing
     tracks" (and "Release to production" later) > Invite.
2. Give the key to EAS, either way:
   - **Recommended:** `eas credentials -p android` > production > Google
     Service Account > upload the JSON. EAS stores it; nothing on your disk is needed.
   - **Or** keep it locally in `secrets/` (ignored by git) and run
     `export GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH=./secrets/google-play-service-account.json`
     before submitting. `eas.json` reads that variable; when it's not set, EAS
     uses the uploaded key.
3. Build and submit:

```sh
eas build -p android --profile production --auto-submit
# or, for an existing build:
eas submit -p android --profile production --latest
```

`eas.json` submits to the **internal** track with `releaseStatus: "draft"`,
because Google refuses anything else while the app has never been published.
After the first release is out, you can change it to `"completed"` so new
builds go straight to testers instead of waiting as a draft for you to roll
out in Play Console.

---

## What only the owner can provide

- Expo account login (`eas login`) and approving the keystore generation.
- Google Play developer account (done), app creation and every form above.
- A reviewer email inbox for App access.
- Google Cloud service account JSON key, uploaded to EAS (never into the repo).
- Privacy policy live at https://muslimpromax.app/privacy and the delete-account
  page live at https://muslimpromax.app/delete-account.
- Supabase redirect URL `muslimpromax://auth-callback` allowed.
- Store listing text, feature graphic and screenshots.
- Reciter rights for the bundled adhan recordings (see `CREDITS.md`) before a
  public release.
