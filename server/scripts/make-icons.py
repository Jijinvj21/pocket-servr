"""Generate PWA icons and iOS splash screens (Pillow, already in Termux)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
BG = (11, 13, 18)
A, B = (124, 92, 255), (62, 199, 255)


def gradient(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size - 2)
            px[x, y] = tuple(int(A[i] + (B[i] - A[i]) * t) for i in range(3))
    return img


def icon(size, maskable=False, rounded=True):
    s = size * 4  # supersample, then downscale for smooth edges
    base = gradient(s).convert("RGBA")
    if rounded and not maskable:
        mask = Image.new("L", (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.23), fill=255)
        base.putalpha(mask)
    d = ImageDraw.Draw(base)
    k = 0.62 if maskable else 0.78          # maskable keeps artwork in the 80% safe zone
    w = s * k
    ox, oy = (s - w) / 2, (s - w) / 2
    # "screen" card
    d.rounded_rectangle([ox, oy + w * 0.12, ox + w, oy + w * 0.88], radius=int(w * 0.14), fill=(255, 255, 255, 46))
    # play triangle
    cx, cy, r = s / 2 + w * 0.03, s / 2, w * 0.2
    d.polygon([(cx - r * 0.8, cy - r), (cx - r * 0.8, cy + r), (cx + r, cy)], fill=(255, 255, 255, 255))
    # pocket smile
    d.arc([ox + w * 0.3, oy + w * 0.5, ox + w * 0.7, oy + w * 0.78], 20, 160, fill=(255, 255, 255, 150), width=int(w * 0.035))
    return base.resize((size, size), Image.LANCZOS)


icon(192).save(OUT / "icon-192.png")
icon(512).save(OUT / "icon-512.png")
icon(512, maskable=True).save(OUT / "icon-maskable-512.png")
icon(180, rounded=False).convert("RGB").save(OUT / "apple-touch-icon.png")
icon(32).save(OUT / "favicon-32.png")

# iOS launch screens: (width, height) in device pixels, portrait.
SPLASH = [(1320, 2868), (1206, 2622), (1290, 2796), (1179, 2556), (1284, 2778), (1170, 2532), (1125, 2436), (828, 1792), (750, 1334)]
mark = icon(360)
try:
    font = ImageFont.truetype("/system/fonts/Roboto-Medium.ttf", 64)
except OSError:
    font = ImageFont.load_default()
for w, h in SPLASH:
    img = Image.new("RGB", (w, h), BG)
    m = mark.resize((int(w * 0.28),) * 2, Image.LANCZOS)
    img.paste(m, ((w - m.width) // 2, int(h * 0.40) - m.height // 2), m)
    d = ImageDraw.Draw(img)
    f = font.font_variant(size=int(w * 0.05)) if hasattr(font, "font_variant") else font
    text = "Pocket Media"
    tw = d.textlength(text, font=f)
    d.text(((w - tw) / 2, int(h * 0.40) + m.height // 2 + int(w * 0.06)), text, fill=(232, 235, 242), font=f)
    img.save(OUT / f"splash-{w}x{h}.png", optimize=True)
print("icons written to", OUT)
