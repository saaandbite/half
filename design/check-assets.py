"""Run from repo root with Python 3 and Pillow."""
from pathlib import Path
from PIL import Image, ImageChops
import xml.etree.ElementTree as ET

public = Path("public")
layers = Path("design/layers")
sizes = {}
def expect(folder, names, size, ext="webp"):
    for name in names.split():
        sizes[public / folder / (name + "." + ext)] = size

expect("landing","hero-wide sky-wide",(2400,1350))
expect("landing","hero-tall sky-tall",(1080,1350))
expect("landing","hero-left hero-right",(910,910))
expect("landing","whale",(1500,500))
expect("landing","whale-left whale-right",(750,500))
expect("landing","proof",(1600,1200))
expect("landing","step-split step-talk step-join",(1200,1200))
expect("art","merge",(1280,1180))
expect("art","merge-left merge-right",(640,1180))
expect("art","lobby-left lobby-right solved-left solved-right time-up paused finished",(1080,900))
expect("brand","og",(1200,630))
expect("brand","devpost-thumbnail",(1500,1000))
expect("brand","mark mark-light mark-left mark-right icon-512 icon-maskable-512",(512,512),"png")
expect("brand","icon-192",(192,192),"png")
expect("brand","apple-touch-icon",(180,180),"png")
expect("brand","wordmark",(676,256),"png")
expect("brand","lockup",(972,256),"png")
def check(file, size, transparent):
    im = Image.open(file)
    assert im.size == size, (file, im.size)
    alpha = im.convert("RGBA").getchannel("A")
    if transparent:
        assert alpha.getextrema() in ((0,254),(0,255)), file
        for x in (0,size[0]-1):
            for y in (0,size[1]-1):
                assert alpha.getpixel((x,y)) == 0, (file,x,y)
    else:
        assert alpha.getextrema()==(255,255), file

for file,size in sizes.items():
    name=file.stem
    limit={"hero-wide":300000,"hero-tall":300000,"merge":250000}.get(name,100000)
    assert file.stat().st_size <= limit, file
    clear = not name.startswith(("hero-wide","hero-tall","sky-","merge","icon-","apple-","og","devpost"))
    check(file,size,clear)
    if clear and file.suffix==".webp":
        check(layers/(name+".png"),size,True)
for name in "mark mark-light mark-left mark-right mark-mono lockup wordmark".split():
    file=public/"brand"/(name+".svg")
    root=ET.parse(file).getroot()
    assert root.attrib["viewBox"].endswith(" 64")
    assert all(e.tag.split("}")[-1] in ("svg","defs","clipPath","rect","g","path") for e in root.iter())
    assert file.stat().st_size < 100000
def compare(a,b):
    assert a.size == b.size
    assert all(band.getbbox() is None for band in ImageChops.difference(a,b).split())
def read(f):
    return Image.open(f).convert("RGBA")
compare(Image.alpha_composite(read("public/brand/mark-left.png"),read("public/brand/mark-right.png")),read("public/brand/mark.png"))
whale=read(layers/"whale.png")
for x,side in [(0,"left"),(750,"right")]:
    compare(whale.crop((x,0,x+750,500)),read(layers/f"whale-{side}.png"))
art=read("public/art/merge.webp")
for i in range(5):
    region=art.crop((400,i*236+48,880,i*236+188))
    assert min(v[0] for v in region.getextrema())>220, i
print(f"OK · {len(sizes)} public rasters, 7 vectors, {len(list(layers.glob('*.png')))} transparent PNG layers, composites and five text zones")
