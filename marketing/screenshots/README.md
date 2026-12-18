# Ad & App Store screenshots

All images are 1290×2796 (iPhone 6.9"/6.7", the size App Store Connect and most ad
platforms accept), rendered from the app with demo data: user "Ahmed", circle
"Family Circle", New Jersey prayer times (ISNA). No real user data.

## `appstore/`: captioned, ready to post
| File | Headline | Use for |
|---|---|---|
| 01-today | Pray on time. Keep your light. | Hero / first App Store slot |
| 02-prayer-time | The adhan, right on time. | Adhan feature |
| 03-circle | Pray together. | Community / referral ads |
| 04-proof-verified | Proof, not pressure. | Plus upsell |
| 05-tasbih | Dhikr that feels real. | Feature carousel |
| 06-dua-morning | Du'as you understand. | Content / SEO ads |
| 07-today-ramadan | Ramadan, on time. | Ramadan campaign |
| 08-plus | Free forever. Plus when ready. | Pricing / trust |

Regenerate with `python3 marketing/screenshots/make_framed.py` after editing `FRAMES`.

## `raw/`: plain screens, for your own layouts, videos and overlays
01 welcome · 02 onboarding-name · 03 today · 04 today-prayers · 05 today-ramadan ·
06 prayer-time · 07 circle · 08 tools · 09 tasbih · 10 qibla · 11 dua-library ·
12 dua-morning · 13 quran · 14 proof-verified · 15 milestone · 16 plus · 17 profile ·
18 alert-voice · 19 prayer-settings

## Not included (need the installed iPhone app)
Rendered in a browser, so a few things differ slightly from a real iPhone: glass panels
show less blur, and these screens can't be captured here. Take them from TestFlight:
- **Salah Focus** app locking and the iOS block screen (Screen Time)
- **Proof Mode camera** (needs a real camera)
- **Lock-screen prayer notification** with the spoken alert or adhan
- **Live Qibla compass** (needs the phone's compass)
