"""
Fetch reference prayer timetables from the free AlAdhan API
(https://aladhan.com/prayer-times-api) for the calculation tests.

Usage: python3 scripts/fetch-reference-times.py
Writes src/lib/__tests__/fixtures/aladhan-reference.json. Re-run only to refresh.
latitudeAdjustmentMethod=1 (middle of the night) matches adhan-js's default
high-latitude rule, so London in June is comparable.
"""
import json, time, urllib.request, pathlib

CASES = [
    # name, lat, lng, tz, our method, AlAdhan method id, school (0 standard, 1 hanafi)
    ("New York",  40.7128,  -74.0060, "America/New_York", "NorthAmerica",          2, 0),
    ("London",    51.5074,   -0.1278, "Europe/London",    "MuslimWorldLeague",     3, 0),
    ("Cairo",     30.0444,   31.2357, "Africa/Cairo",     "Egyptian",              5, 0),
    ("Makkah",    21.4225,   39.8262, "Asia/Riyadh",      "UmmAlQura",             4, 0),
    ("Karachi",   24.8607,   67.0011, "Asia/Karachi",     "Karachi",               1, 1),
    ("Istanbul",  41.0082,   28.9784, "Europe/Istanbul",  "Turkey",               13, 0),
    ("Dubai",     25.2048,   55.2708, "Asia/Dubai",       "Dubai",                16, 0),
    ("Bayonne NJ",40.6687,  -74.1143, "America/New_York", "NorthAmerica",          2, 1),
]
DATES = ["16-12-2026", "21-06-2026"]

out = []
for name, lat, lng, tz, ours, mid, school in CASES:
    for d in DATES:
        url = (f"https://api.aladhan.com/v1/timings/{d}?latitude={lat}&longitude={lng}"
               f"&method={mid}&school={school}&latitudeAdjustmentMethod=1&timezonestring={tz}")
        req = urllib.request.Request(url, headers={"User-Agent": "prayer-times-tests"})
        data = json.load(urllib.request.urlopen(req, timeout=20))["data"]
        t = data["timings"]
        out.append({
            "city": name, "lat": lat, "lng": lng, "tz": tz, "method": ours,
            "madhab": "hanafi" if school else "shafi", "date": d,
            "aladhanMethod": data["meta"]["method"]["name"],
            "times": {k.lower(): t[k][:5] for k in ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]},
        })
        time.sleep(0.3)

p = pathlib.Path(__file__).resolve().parent.parent / "src/lib/__tests__/fixtures/aladhan-reference.json"
p.write_text(json.dumps(out, indent=1) + "\n")
print(p, len(out), "timetables")
