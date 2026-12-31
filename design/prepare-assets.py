"""Turns the artwork masters into what the site loads. Run from the repo root: python design/prepare-assets.py"""
from pathlib import Path
from PIL import Image

L, P = Path("design/layers"), Path("public")

# Trim empty margins, so pictures fill the space they are given.
for name, width in {"step-split": 900, "step-talk": 1100, "step-join": 900, "proof": 1200}.items():
    im = Image.open(L / f"{name}.png").convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox())
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(P / "landing" / f"{name}.webp", quality=84, method=6)
for name in ("time-up", "paused", "finished"):
    im = Image.open(L / f"{name}.png").convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox())
    im = im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS)
    im.save(P / "art" / f"{name}.webp", quality=84, method=6)

# Devpost and most link previews do not take WebP.
for name in ("og", "devpost-thumbnail"):
    Image.open(P / "brand" / f"{name}.webp").convert("RGB").save(P / "brand" / f"{name}.jpg", quality=90, optimize=True, progressive=True)

# The hero sky: blend the painted scene softly into the flat halves, and add sky on top for tall screens.
PERIOD, CUSP = 136, 131  # one cloud lobe of the seam, in pixels, and where the first one ends
for name, start, extra in (("wide", 536, 3), ("tall", 640, 10)):
    im = Image.open(P / "landing" / f"sky-{name}.webp").convert("RGB")
    w, h = im.size
    if name == "wide":
        # The middle of the table is painted into the sky. Lift it out as its own layer and
        # cover the hole with the water just above, so the table can close when the friends meet.
        box = (904, 1190, 1496, 1294)
        im.crop((908, 1194, 1492, 1290)).save(P / "landing" / "hero-table.webp", quality=90, method=6)
        water = im.crop((box[0], box[1] - 106, box[2], box[3] - 106))
        im.paste(water, box[:2])
    lobe = im.crop((0, CUSP, w, CUSP + PERIOD))
    flat = Image.new("RGB", (w, h + PERIOD * extra))
    for y in range((CUSP % PERIOD) - PERIOD, flat.height, PERIOD):
        flat.paste(lobe, (0, y))
    fade = Image.new("L", (1, h), 0)
    for y in range(h):
        t = min(1, max(0, (y - start) / 150))
        fade.putpixel((0, y), round(255 * t * t * (3 - 2 * t)))
    flat.paste(im, (0, PERIOD * extra), fade.resize((w, h)))
    flat.save(P / "landing" / f"hero-sky-{name}.webp", quality=84, method=6)
