# MuslimProMax Plus: payments setup

Plus unlocks **AI Proof Mode** and **Salah Focus**. Everything else stays free.

| Plan | Price | Trial |
| --- | --- | --- |
| Monthly | $4.99 / month | 7 days free |
| Yearly | $29.99 / year (50% less than monthly) | 7 days free |

Payments run through **RevenueCat** on top of Google Play Billing (Android, first) and the App Store (iPhone, later). The same app code works for both stores; iOS only needs its products and key.

## How it fits together

```
App (react-native-purchases) ──buy──▶ Google Play / App Store
        │  appUserID = Supabase user id
        ▼
   RevenueCat ──webhook──▶ supabase/functions/revenuecat-webhook ──▶ public.entitlements
                                                                         │
                         supabase/functions/verify-prayer ◀── is_plus() ─┘
```

- **App**: `src/features/plus/purchases.ts` (configure, log in/out with Supabase auth, offerings, purchase, restore, live updates) and `usePlus()`. Logic in `purchasesCore.ts`, prices and wording in `pricing.ts`, the lock decision in `gate.ts`. Paywall: `app/paywall.tsx`.
- **Server truth**: table `public.entitlements` (migration `supabase/migrations/0013_entitlements.sql`). People can read only their own row; only the webhook writes. `public.is_plus(uid)` answers "is this person Plus right now?".
- **Webhook**: `supabase/functions/revenuecat-webhook`. Checks the Authorization value, then applies each event once, in order (replays and late events are ignored).
- **Proof Mode on the server**: `verify-prayer` refuses non-subscribers with `plus_required` when the `PLUS_ENFORCED` secret is `true`; the app opens the paywall.

## Switches (nobody gets locked out by accident)

| Switch | Where | Effect |
| --- | --- | --- |
| `"plus": true` | `src/lib/features.json` | Shows the paywall, badges and plan table. Off today. |
| `EXPO_PUBLIC_PLUS_ENFORCED=true` | EAS environment variables (per build profile) | Locks Proof Mode and Salah Focus for non-subscribers in the app. Needs `"plus": true` too. Unset = **early access**: everything unlocked, the paywall says so. |
| `PLUS_ENFORCED=true` | Supabase Edge Function secret | `verify-prayer` refuses non-subscribers (`plus_required`). |

Turn enforcement on only after the products are live and a test purchase has worked end to end. Set the server secret last, once the builds people actually use have `"plus": true`: older builds without the paywall would show the server's "Proof Mode is part of Plus" message with no way to subscribe.

## Owner steps

### 1. Google Play Console (Android)

1. **Payments profile**: Play Console → Setup → Payments profile. Google Play can't sell subscriptions without a merchant (payments) profile linked to the developer account. Fill in bank and tax details.
2. Upload a build that includes `react-native-purchases` (any EAS **development**, **preview** or **production** build made after this change) to at least the **internal testing** track. Play won't let you create subscriptions until an app bundle with the billing permission has been uploaded.
3. Monetize → Products → **Subscriptions** → Create subscription:
   - Product ID: `plus`, name: "MuslimProMax Plus".
   - Base plan `monthly`: auto-renewing, billing period **1 month (P1M)**, price **$4.99** (let Play convert other countries, then review).
   - Base plan `yearly`: auto-renewing, billing period **1 year (P1Y)**, price **$29.99**.
   - On **each** base plan add an offer: eligibility "New customer acquisition", one phase **Free trial, 7 days**. Activate the offers and base plans.
4. Setup → License testing: add your Google account(s) as **license testers** (purchases are free and renew fast).

### 2. RevenueCat

1. Create a project "MuslimProMax" at app.revenuecat.com.
2. Add a **Google Play** app, package name `com.flicktek.muslimpromax`.
3. Link Play with a **service account**: follow RevenueCat's "Google Play service credentials" guide (Google Cloud service account with the Pub/Sub and Android Publisher access it lists, invited in Play Console → Users and permissions with financial data + manage orders). Upload the JSON key to RevenueCat. It can take up to 36 hours before Google accepts it.
4. Products: import `plus:monthly` and `plus:yearly` (Play names base plans `subscriptionId:basePlanId`).
5. Entitlements: create **`plus`** and attach both products. (The app and the webhook check exactly this id.)
6. Offerings: the **`default`** offering (current) with two packages: **Monthly** (`$rc_monthly`) → `plus:monthly`, **Annual** (`$rc_annual`) → `plus:yearly`.
7. API keys: copy the **public** Google Play SDK key (starts with `goog_`).

### 3. App keys (EAS)

```
eas env:create --name EXPO_PUBLIC_REVENUECAT_ANDROID_KEY --value goog_xxx --environment development --environment preview --environment production --visibility plaintext
```

These are public keys (they ship inside the app). Later, the same for `EXPO_PUBLIC_REVENUECAT_IOS_KEY` (`appl_…`). Leave `EXPO_PUBLIC_PLUS_ENFORCED` unset for now. Rebuild: `eas build --profile development --platform android`.

Purchases need an installed build. In **Expo Go** and on the **website** the paywall says "Purchases need the installed app"; on the website a subscriber is still recognised through the server row.

### 4. Database and functions (lead)

```
supabase db push                                   # applies 0013_entitlements.sql
openssl rand -hex 32                               # make the webhook value
supabase secrets set REVENUECAT_WEBHOOK_AUTH=<that value>
supabase functions deploy revenuecat-webhook --no-verify-jwt
supabase functions deploy verify-prayer            # JWT verification stays on
```

`--no-verify-jwt` is required for the webhook: RevenueCat has no Supabase token, and the function checks the Authorization value itself.

### 5. Webhook in RevenueCat

Project settings → Integrations → **Webhooks** → Add:

- URL: `https://fuyvrcfejiwwqttcqdfa.supabase.co/functions/v1/revenuecat-webhook`
- Authorization header value: the same value stored in `REVENUECAT_WEBHOOK_AUTH` (either the bare value or `Bearer <value>` works).
- Environment: both production and sandbox (sandbox is what license testers produce).
- Press **Send test event**: the function answers 200 with `"ignored": "test_event"`.

### 6. Test end to end (license tester, Android dev build)

1. Sign in to the app, open the paywall (You tab → See MuslimProMax Plus). Prices and "Start 7-day free trial" come from Play.
2. Buy yearly with the license tester account. The paywall closes; You tab shows "Plus member".
3. Supabase → Table editor → `entitlements`: a row for your user with `is_plus = true`, `period_type = trial`, `expires_at` a few minutes ahead (test subscriptions renew every few minutes).
4. Cancel in Play Store → Subscriptions: the row keeps `is_plus = true` until `expires_at`, then an EXPIRATION event sets it false.
5. Reinstall the app and use **Restore purchases**: Plus comes back.
6. Then turn on enforcement (`EXPO_PUBLIC_PLUS_ENFORCED=true` in EAS + rebuild, `supabase secrets set PLUS_ENFORCED=true`) and check a free account sees the paywall from Proof Mode and Salah Focus.

### 7. Later: App Store Connect (iPhone)

1. Agreements, Tax, and Banking: accept the **Paid Apps** agreement and add bank and tax info.
2. App → Subscriptions: a group "MuslimProMax Plus" with two auto-renewable subscriptions, e.g. `com.flicktek.muslimpromax.plus.monthly` ($4.99, 1 month) and `com.flicktek.muslimpromax.plus.yearly` ($29.99, 1 year), each with an **introductory offer: Free, 1 week**.
3. RevenueCat: add an App Store app (bundle `com.flicktek.muslimpromax`), upload an **In-App Purchase key** (App Store Connect → Users and Access → Integrations), import the two products, attach them to entitlement `plus`, and add them to the `default` offering's Monthly and Annual packages.
4. EAS env `EXPO_PUBLIC_REVENUECAT_IOS_KEY=appl_…`, rebuild, test with a Sandbox tester.
5. App Review needs the Terms (https://muslimpromax.app/terms) and Privacy (https://muslimpromax.app/privacy) links in the app's metadata too; the paywall already shows them with the renewal terms.

## Edge cases handled

- **Cancelled purchase**: nothing shown. **Pending** (slow Android payment methods): "Plus unlocks as soon as Google Play confirms it"; the live listener and the webhook unlock it later.
- **Already subscribed**: paywall shows "You're a Plus member" with Manage subscription. A store "already owned" error triggers a restore.
- **Cancellation** keeps access until `expires_at`; **refunds** arrive as a CANCELLATION with the refund time as expiry; **billing issues** keep access through the grace period.
- **Transfers** (restore on a different account) move the row from the old account to the new one.
- **Anonymous RevenueCat ids** (`$RCAnonymousID:…`) never create rows; the app logs in with the Supabase user id before buying.
- Deleting an account deletes its `entitlements` row (foreign key cascade). The store subscription itself must be cancelled in Google Play / App Store.
