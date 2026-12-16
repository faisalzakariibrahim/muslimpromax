"""Generate the Tasbih click sounds (assets/sounds/*.wav).

Synthesized here so they're reproducible and license-free: a short resonant
"tock" (decaying sine + a noise transient) whose pitch matches each bead
material, as in the design prototype. Run: python3 scripts/make-tasbih-sounds.py
"""
import math, random, struct, wave, pathlib

RATE = 44100
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "sounds"
MATERIAL_HZ = {"olive": 1100, "amber": 720, "green": 1500, "white": 2000, "onyx": 1700}

def tock(freq, dur=0.07, vol=0.9, seed=7):
    rnd = random.Random(seed)
    n = int(RATE * dur)
    out, lp = [], 0.0
    for i in range(n):
        t = i / RATE
        body = math.sin(2 * math.pi * freq * t) * math.exp(-t * 70)
        body += 0.35 * math.sin(2 * math.pi * freq * 2.7 * t) * math.exp(-t * 120)
        lp += 0.35 * ((rnd.random() * 2 - 1) - lp)  # soft noise for the strike
        strike = lp * math.exp(-t * 400) * 0.6
        out.append((body + strike) * vol)
    return out

def silence(sec): return [0.0] * int(RATE * sec)

def mix_at(base, add, offset_sec):
    start = int(RATE * offset_sec)
    need = start + len(add)
    if len(base) < need: base = base + [0.0] * (need - len(base))
    for i, v in enumerate(add): base[start + i] += v
    return base

def write(name, samples):
    peak = max(1e-9, max(abs(s) for s in samples))
    scale = 0.85 / peak
    fade = int(RATE * 0.005)
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        frames = bytearray()
        for i, s in enumerate(samples):
            g = min(1.0, (len(samples) - i) / fade)
            frames += struct.pack("<h", int(max(-1, min(1, s * scale * g)) * 32767))
        w.writeframes(bytes(frames))

OUT.mkdir(parents=True, exist_ok=True)
for mat, hz in MATERIAL_HZ.items():
    write(f"bead-{mat}.wav", tock(hz))
f = MATERIAL_HZ["olive"]
write("marker.wav", mix_at(mix_at(tock(f), tock(f * 1.6, vol=0.6), 0.1), tock(f * 1.6, vol=0.6), 0.18))
write("undo.wav", tock(f * 0.7, vol=0.7))
done = silence(0.0)
for i, d in enumerate((0.0, 0.13, 0.26)):
    done = mix_at(done, tock(f * (1 + i * 0.3), dur=0.35), d)
write("done.wav", done)
print("wrote", sorted(p.name for p in OUT.glob("*.wav")))
