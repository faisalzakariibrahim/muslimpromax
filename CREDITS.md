# Credits & licenses

MuslimProMax uses the following open-source software, data and recordings.

## Prayer times
- **adhan-js** by Batoul Apps, MIT License. https://github.com/batoulapps/adhan-js
  On-device prayer time and Qibla calculation (all methods, Hanafi/Standard Asr).
- **AlAdhan API** (https://aladhan.com/prayer-times-api), free public API.
  Optional fallback and "Check my times" comparison; reference timetables for tests
  (`scripts/fetch-reference-times.py`).

## Qur'an
- **Transliteration**: fawazahmed0/quran-api, edition `ara-quran-la1` (public domain, Unlicense;
  originally from quran411.com). https://github.com/fawazahmed0/quran-api
  Rebuild with `scripts/build-quran-translit.py`. Check the original source's terms before release.

## Du'a & Adhkar
- **Dua & Dhikr** by Fitrahive, MIT License. https://github.com/fitrahive/dua-dhikr
  Translations, transliterations, sources and benefits. License text:
  `src/features/content/data/duas-sourced.LICENSE.txt`.
- Arabic Hisnul Muslim categories (bundled `azkar` dataset).

## Adhan recordings
From the Internet Archive collection **"Adhan Notifications"**
(https://archive.org/details/adhan.notifications), marked *Public Domain Mark 1.0* by its uploader.
- Nasser al-Qatami: Adhan
- Ahmed al-Imadi: Adhan
- Mishary Rashid Alafasy: Fajr Adhan

> ⚠️ The Internet Archive does not verify uploaders' licence claims, and these are
> recordings by well-known reciters. **Confirm the rights with the reciters (or replace
> the recordings) before App Store release.** Files: `assets/adhan/`,
> `assets/sounds/adhan-*.wav` (29.5 s alert versions, trimmed and faded).

## Voice
- Spoken prayer alerts are generated with **ElevenLabs** (built-in voices Brian and Sarah)
  under the account's plan terms. The free plan is non-commercial: upgrade before selling Plus.

## Proof Mode
- Image checks use **Claude** by Anthropic via the Anthropic API.
