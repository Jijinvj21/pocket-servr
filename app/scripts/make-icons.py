"""App icon, Android adaptive icon and splash mark (Pillow). Run: python scripts/make-icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "assets"
OUT.mkdir(exist_ok=True)
BG = (10, 10, 12, 255)
ACCENT = (225, 29, 72, 255)   # design token accent #E11D48
WHITE = (248, 250, 252, 255)


def mark(size, scale=1.0, transparent=False):
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0) if transparent else BG)
    d = ImageDraw.Draw(img)
    w = s * 0.56 * scale
    x0, y0 = (s - w) / 2, (s - w * 0.78) / 2
    # rounded "screen" outline
    d.rounded_rectangle([x0, y0, x0 + w, y0 + w * 0.78], radius=int(w * 0.16), outline=WHITE, width=int(w * 0.07))
    # play triangle
    cx, cy, r = s / 2 + w * 0.03, s / 2, w * 0.17
    d.polygon([(cx - r * 0.8, cy - r), (cx - r * 0.8, cy + r), (cx + r, cy)], fill=ACCENT)
    return img.resize((size, size), Image.LANCZOS)


mark(1024).convert("RGB").save(OUT / "icon.png")
mark(1024, scale=0.72, transparent=True).save(OUT / "adaptive-icon.png")   # foreground inside the safe zone
mark(512, scale=0.9, transparent=True).save(OUT / "splash-icon.png")
mark(48).save(OUT / "favicon.png")
print("assets written to", OUT)
