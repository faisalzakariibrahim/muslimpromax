"""
Build src/features/content/data/duas-sourced.json from the MIT-licensed
Dua & Dhikr dataset by Fitrahive (https://github.com/fitrahive/dua-dhikr).

Usage: python3 scripts/build-sourced-duas.py <path-to-dua-dhikr-checkout>
Text is copied as published; only formatting is normalized (source prefix,
Indonesian spellings of collector names, repeat counts parsed from notes).
"""
import json, re, sys, pathlib

src = pathlib.Path(sys.argv[1]) / "data" / "dua-dhikr"
out = pathlib.Path(__file__).resolve().parent.parent / "src/features/content/data/duas-sourced.json"

COLLECTIONS = [
    ("morning-dhikr", "Morning Adhkar", "أذكار الصباح"),
    ("evening-dhikr", "Evening Adhkar", "أذكار المساء"),
    ("dhikr-after-salah", "After Salah", "الأذكار بعد الصلاة"),
    ("daily-dua", "Daily Du'as", "أدعية يومية"),
    ("selected-dua", "Selected Du'as", "أدعية مختارة"),
]

def source(s):
    s = (s or "").strip()
    if not s:
        return None
    s = re.sub(r"^HR\.\s*", "Narrated by ", s)
    s = s.replace("Tirmidzi", "Tirmidhi").replace("Dzar", "Dharr")
    return s

def count(notes):
    m = re.search(r"(\d+)\s*x", notes or "")
    return int(m.group(1)) if m else 1

result = []
for slug, title, title_ar in COLLECTIONS:
    items = []
    for x in json.load(open(src / slug / "en.json", encoding="utf-8")):
        items.append({
            "title": x["title"].strip(),
            "ar": x["arabic"].strip(),
            "tr": x["latin"].strip(),
            "en": x["translation"].strip(),
            "notes": (x.get("notes") or None),
            "count": count(x.get("notes")),
            "source": source(x.get("source")),
            "benefit": (x.get("benefits") or x.get("fawaid") or None),
        })
    result.append({"slug": slug, "title": title, "titleAr": title_ar, "items": items})

out.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(out, sum(len(c["items"]) for c in result), "duas")
