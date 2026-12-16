"""Generate the Tasbih sounds (assets/sounds/*.wav) from the design prototype.

This is a faithful offline render of the prototype's Web Audio click
(MuslimProMax Prototype.dc.html, `tbClick`):

    buffer : 50 ms of white noise shaped by (1 - i/n)^7
    filter : BiquadFilter type "bandpass", frequency = material pitch, Q = 5
    gain   : bead 1.4 · marker 1.4 + two 0.7 echoes at x1.6 pitch (+0.10 s,
             +0.18 s) · undo 0.8 at x0.7 pitch · done three 1.0 clicks at
             x1.0 / x1.3 / x1.6 pitch (+0, +0.13, +0.26 s)

The bandpass uses the Web Audio spec's biquad coefficients (RBJ cookbook,
constant 0 dB peak gain), so the tone matches what the prototype played in
the browser. The prototype draws fresh noise for every click; here each
material gets four takes with different noise so counting never sounds like
one sample on repeat.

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
# MATS[...].freq in the prototype.
MATERIAL_HZ = {"olive": 1100, "amber": 720, "green": 1500, "white": 2000, "onyx": 1700}
BURST_SEC = 0.05
TAIL_SEC = 0.06  # let the filter ring out after the burst
Q = 5.0


def bandpass(samples, freq):
    """Web Audio BiquadFilterNode 'bandpass' (constant 0 dB peak gain)."""
    w0 = 2 * math.pi * freq / RATE
    alpha = math.sin(w0) / (2 * Q)
    b0, b1, b2 = alpha, 0.0, -alpha
    a0, a1, a2 = 1 + alpha, -2 * math.cos(w0), 1 - alpha
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    x1 = x2 = y1 = y2 = 0.0
    out = []
    for x in samples:
        y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out.append(y)
        x2, x1, y2, y1 = x1, x, y1, y
    return out


def click(rnd, freq, vol):
    """One prototype `play(delay, freq, vol)` with delay handled by the caller."""
    n = int(RATE * BURST_SEC)
    burst = [(rnd.random() * 2 - 1) * (1 - i / n) ** 7 for i in range(n)]
    burst += [0.0] * int(RATE * TAIL_SEC)
    return [s * vol for s in bandpass(burst, freq)]


def place(base, add, at_sec):
    start = int(RATE * at_sec)
    need = start + len(add)
    if len(base) < need:
        base += [0.0] * (need - len(base))
    for i, v in enumerate(add):
        base[start + i] += v
    return base


def write(name, samples, scale):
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


def peak(s):
    return max(1e-9, max(abs(v) for v in s))


OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob("*.wav"):
    old.unlink()

for mat, f in MATERIAL_HZ.items():
    rnd = random.Random(f"proto-{mat}")
    beads = [click(rnd, f, 1.4) for _ in range(TAKES)]
    marker = place(place(click(rnd, f, 1.4), click(rnd, f * 1.6, 0.7), 0.10), click(rnd, f * 1.6, 0.7), 0.18)
    undo = click(rnd, f * 0.7, 0.8)
    done = [0.0]
    for i, at in enumerate((0.0, 0.13, 0.26)):
        done = place(done, click(rnd, f * (1 + i * 0.3), 1.0), at)

    # One scale per material keeps the prototype's relative levels between
    # bead / marker / undo / done; loudest event lands at about -2 dBFS.
    scale = 0.8 / max(peak(s) for s in beads + [marker, undo, done])
    for t, s in enumerate(beads, 1):
        write(f"bead-{mat}-{t}.wav", s, scale)
    write(f"marker-{mat}.wav", marker, scale)
    write(f"undo-{mat}.wav", undo, scale)
    write(f"done-{mat}.wav", done, scale)

print("wrote", len(list(OUT.glob("*.wav"))), "files")
