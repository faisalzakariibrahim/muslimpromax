"""Generate the Tasbih sounds (assets/sounds/*.wav).

Modal synthesis of two beads knocking together, so the sounds are
reproducible and license-free. A real bead "clack" is not a tone: it is a
sub-millisecond contact transient that excites a handful of inharmonic
resonances which die away in a few milliseconds, usually followed by a
smaller second contact as the bead settles against the next one. Each
material gets its own resonances and damping (wood is dull and dies fast,
stone and jade ring a little longer), and every material gets several takes
with small random differences so fast counting never sounds like one sample
on repeat.

Run: python3 scripts/make-tasbih-sounds.py
"""
import math
import pathlib
import random
import struct
import wave

RATE = 44100
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "sounds"
TAKES = 4

# (mode frequencies in Hz, decay time-constant in ms per mode, noise brightness 0..1)
MATERIALS = {
    "olive": ([1650, 2780, 4150, 5900], [9, 6, 4, 3], 0.35),   # wood: dull, short
    "amber": ([2150, 3500, 5050, 7200], [12, 8, 5, 3.5], 0.5),  # resin
    "green": ([2850, 4650, 6750, 9100], [22, 15, 10, 7], 0.7),  # jade: bright, rings
    "white": ([3300, 5450, 7900, 10400], [16, 11, 8, 5], 0.8),  # pearl: crisp
    "onyx": ([2500, 4150, 6200, 8700], [20, 14, 9, 6], 0.65),   # stone
}


def contact(rnd, freqs, decays_ms, bright, amp=1.0, jitter=0.03):
    """One bead-on-bead contact: noise transient + decaying inharmonic modes."""
    dur = 0.09
    n = int(RATE * dur)
    out = [0.0] * n
    # Modes: each with slightly randomised pitch, phase and level.
    for i, (f, d) in enumerate(zip(freqs, decays_ms)):
        f *= 1 + rnd.uniform(-jitter, jitter)
        tau = (d / 1000) * rnd.uniform(0.85, 1.15)
        level = amp * (0.9 ** i) * rnd.uniform(0.75, 1.0)
        ph = rnd.uniform(0, 2 * math.pi)
        w = 2 * math.pi * f / RATE
        for k in range(n):
            out[k] += level * math.sin(w * k + ph) * math.exp(-k / (RATE * tau))
    # Contact transient: ~0.6 ms of noise, high-passed by `bright`.
    burst = int(RATE * 0.0006 * rnd.uniform(0.8, 1.3))
    prev = 0.0
    for k in range(burst):
        x = rnd.uniform(-1, 1)
        hp = x - prev * (1 - bright)  # crude high-pass: brighter = more top end
        prev = x
        out[k] += amp * 0.9 * hp * (1 - k / burst)
    return out


def place(base, add, at_sec, gain=1.0):
    start = int(RATE * at_sec)
    need = start + len(add)
    if len(base) < need:
        base += [0.0] * (need - len(base))
    for i, v in enumerate(add):
        base[start + i] += v * gain
    return base


def write(name, samples, peak=0.7):
    top = max(1e-9, max(abs(s) for s in samples))
    scale = peak / top
    fade = int(RATE * 0.004)
    frames = bytearray()
    for i, s in enumerate(samples):
        g = min(1.0, (len(samples) - i) / fade)
        frames += struct.pack("<h", int(max(-1.0, min(1.0, s * scale * g)) * 32767))
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(bytes(frames))


def bead(rnd, freqs, decays, bright):
    s = contact(rnd, freqs, decays, bright)
    # The bead settles against its neighbour a few ms later, quieter.
    s = place(s, contact(rnd, freqs, decays, bright, amp=1.0, jitter=0.05), rnd.uniform(0.007, 0.014), rnd.uniform(0.25, 0.45))
    # Faint third tick on some takes.
    if rnd.random() < 0.5:
        s = place(s, contact(rnd, freqs, decays, bright, jitter=0.06), rnd.uniform(0.02, 0.03), rnd.uniform(0.08, 0.15))
    return s


OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob("*.wav"):
    old.unlink()

for mat, (freqs, decays, bright) in MATERIALS.items():
    for t in range(1, TAKES + 1):
        rnd = random.Random(f"{mat}-{t}")
        write(f"bead-{mat}-{t}.wav", bead(rnd, freqs, decays, bright))

# Marker: the flat spacer clacks against two beads — two firm contacts.
rnd = random.Random("marker")
wood = MATERIALS["olive"]
lower = [f * 0.8 for f in wood[0]]
m = bead(rnd, lower, [d * 1.3 for d in wood[1]], wood[2])
m = place(m, bead(rnd, lower, [d * 1.3 for d in wood[1]], wood[2]), 0.11, 0.85)
write("marker.wav", m)

# Undo: a light, muted tick (bead pushed back, barely touching).
rnd = random.Random("undo")
write("undo.wav", contact(rnd, [f * 0.9 for f in wood[0]], [d * 0.7 for d in wood[1]], 0.2), peak=0.45)

# Done: three soft knocks rising, like beads gathered in the hand.
rnd = random.Random("done")
d = [0.0]
for i, at in enumerate((0.0, 0.16, 0.32)):
    d = place(d, bead(rnd, [f * (1 + 0.12 * i) for f in MATERIALS["amber"][0]], [x * 1.4 for x in MATERIALS["amber"][1]], 0.5), at)
write("done.wav", d)

print("wrote", len(list(OUT.glob("*.wav"))), "files:", sorted(p.name for p in OUT.glob("*.wav")))
