"""Replace the Qur'an transliteration in src/features/content/data/quran.json.

Source: fawazahmed0/quran-api (public domain, Unlicense), edition "ara-quran-la1"
(read-along transliteration, originally from quran411.com).

  curl -o /tmp/la1.json https://raw.githubusercontent.com/fawazahmed0/quran-api/1/editions/ara-quran-la1.json
  python3 scripts/build-quran-translit.py /tmp/la1.json
"""
import json
import sys

DATA = "src/features/content/data/quran.json"

src = json.load(open(sys.argv[1]))["quran"]
by = {(v["chapter"], v["verse"]): v["text"].strip() for v in src}
quran = json.load(open(DATA))
n = 0
for s in quran:
    for v in s["verses"]:
        v["tr"] = by[(s["id"], v["id"])]  # KeyError = the two sources disagree; stop.
        n += 1
json.dump(quran, open(DATA, "w"), ensure_ascii=False, separators=(",", ":"))
print(f"updated {n} verses")
