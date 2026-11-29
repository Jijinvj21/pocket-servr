"""Monochrome "local server" app icon, Android adaptive icon and splash mark (Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "assets"
OUT.mkdir(exist_ok=True)
BLACK = (0, 0, 0, 255)
WHITE = (250, 250, 250, 255)


def server_mark(d, s, scale, ink, paper):
    """Three stacked server units with status lights and vent lines."""
    w = s * 0.56 * scale
    unit_h = w * 0.27
    gap = w * 0.06
    total = unit_h * 3 + gap * 2
    x0 = (s - w) / 2
    y = (s - total) / 2
    r = int(unit_h * 0.28)
    for i in range(3):
        d.rounded_rectangle([x0, y, x0 + w, y + unit_h], radius=r, fill=ink)
        cy = y + unit_h / 2
        lr = unit_h * 0.11
        for k in range(2):                       # status lights
            cx = x0 + w * 0.12 + k * lr * 3
            d.ellipse([cx - lr, cy - lr, cx + lr, cy + lr], fill=paper)
        vx = x0 + w * 0.52                       # vent lines
        for k in range(3):
            lx = vx + k * w * 0.11
            d.rounded_rectangle([lx, cy - unit_h * 0.2, lx + w * 0.05, cy + unit_h * 0.2], radius=int(w * 0.02), fill=paper)
        y += unit_h + gap


def icon(size, scale=1.0, transparent=False, ink=WHITE, paper=BLACK):
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0) if transparent else paper)
    server_mark(ImageDraw.Draw(img), s, scale, ink, paper)
    return img.resize((size, size), Image.LANCZOS)


icon(1024).convert("RGB").save(OUT / "icon.png")
icon(1024, scale=0.72, transparent=True).save(OUT / "adaptive-icon.png")
icon(512, scale=0.9, transparent=True, ink=(128, 128, 128, 255)).save(OUT / "splash-icon.png")  # grey reads on white and black splash
icon(48).save(OUT / "favicon.png")
print("assets written to", OUT)
