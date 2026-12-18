"""
Captioned App Store / ad screenshots (1290x2796, iPhone 6.9"/6.7") from raw/.
Usage: python3 marketing/screenshots/make_framed.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
RAW, OUT = HERE / "raw", HERE / "appstore"
W, H = 1290, 2796
SERIF = "/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf"
SANS = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"

# (raw screenshot, headline, gold word in headline, subline)
FRAMES = [
    ("03-today", "Pray on time.\nKeep your light.", "Keep your light.", "Prayer times, countdown and your Noor, at a glance."),
    ("06-prayer-time", "The adhan,\nright on time.", "right on time.", "Full adhan from beloved reciters, with a special Fajr adhan."),
    ("07-circle", "Pray together.", "together.", "Your Prayer Circle cheers you on with Ameen and MashaAllah."),
    ("14-proof-verified", "Proof, not\npressure.", "pressure.", "One photo of your prayer spot. Checked privately, never stored."),
    ("09-tasbih", "Dhikr that\nfeels real.", "feels real.", "A bead-by-bead tasbih with sound and gentle haptics."),
    ("12-dua-morning", "Du'as you\nunderstand.", "understand.", "Arabic, transliteration and English, with hadith sources."),
    ("05-today-ramadan", "Ramadan,\non time.", "on time.", "Iftar and suhoor countdowns, built right in."),
    ("16-plus", "Free forever.\nPlus when ready.", "Plus when ready.", "Qur'an, Du'a, Tasbih, Qibla and Circles stay free."),
]

def background() -> Image.Image:
    top, mid, bot = (11, 16, 51), (43, 36, 112), (7, 11, 28)
    bg = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(bg)
    for y in range(H):
        t = y / H
        a, b, k = (top, mid, t / 0.35) if t < 0.35 else (mid, bot, (t - 0.35) / 0.65)
        d.line([(0, y), (W, y)], fill=tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3)))
    glow = Image.new("RGB", (W, H), 0)
    ImageDraw.Draw(glow).ellipse([W * 0.55, -300, W * 1.4, 700], fill=(61, 220, 151))
    return Image.blend(bg, Image.composite(glow, bg, glow.convert("L").filter(ImageFilter.GaussianBlur(220))), 0.25)

def frame(name: str, headline: str, gold: str, sub: str) -> Image.Image:
    img = background()
    d = ImageDraw.Draw(img)
    serif, sans = ImageFont.truetype(SERIF, 118), ImageFont.truetype(SANS, 46)
    y = 170
    for line in headline.split("\n"):
        w = d.textlength(line, font=serif)
        d.text(((W - w) / 2, y), line, font=serif, fill=(244, 205, 126) if line == gold else (245, 247, 255))
        y += 140
    y += 20
    words, cur, lines = sub.split(), "", []
    for wd in words:
        t = (cur + " " + wd).strip()
        if d.textlength(t, font=sans) > W - 220: lines.append(cur); cur = wd
        else: cur = t
    lines.append(cur)
    for line in lines:
        d.text(((W - d.textlength(line, font=sans)) / 2, y), line, font=sans, fill=(190, 196, 220))
        y += 62
    # Screen in a rounded device frame
    shot = Image.open(RAW / f"{name}.png").convert("RGB")
    top = y + 70
    sh = H - top + 60  # runs off the bottom edge, like most App Store sets
    sw = int(sh * shot.width / shot.height)
    if sw > W - 180:
        sw = W - 180; sh = int(sw * shot.height / shot.width)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    x = (W - sw) // 2
    r, bez = 92, 18
    shadow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shadow).rounded_rectangle([x - bez, top - bez + 30, x + sw + bez, top + sh + bez + 30], r + bez, fill=170)
    img.paste((0, 0, 0), (0, 0), shadow.filter(ImageFilter.GaussianBlur(40)))
    ImageDraw.Draw(img).rounded_rectangle([x - bez, top - bez, x + sw + bez, top + sh + bez], r + bez, fill=(18, 20, 34), outline=(70, 76, 110), width=4)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw, sh], r, fill=255)
    img.paste(shot, (x, top), mask)
    return img

OUT.mkdir(exist_ok=True)
for i, (name, head, gold, sub) in enumerate(FRAMES, 1):
    frame(name, head, gold, sub).save(OUT / f"{i:02d}-{name.split('-', 1)[1]}.png", optimize=True)
    print(f"{i:02d}-{name}")
