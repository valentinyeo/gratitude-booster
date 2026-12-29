# Draws the app icon: the climber on gold rays. Run: python3 tools/icon.py
import math
from PIL import Image, ImageDraw, ImageFilter

S = 2048
at = lambda x, y, r, k=1: [S * (x - r), S * (y - r * k), S * (x + r), S * (y + r * k)]
im = Image.new("RGB", (S, S), "#1c2344")
d = ImageDraw.Draw(im)
for i in range(12):
    a = i * math.pi / 6 + .13
    d.polygon([(S / 2, S * .53)] + [(S / 2 + 2 * S * math.cos(a + q), S * .53 + 2 * S * math.sin(a + q)) for q in (-.13, .13)], fill="#2f3a72")
glow = Image.new("L", (S, S))
ImageDraw.Draw(glow).ellipse(at(.5, .53, .33), fill=210)
im.paste("#ffc94d", mask=glow.filter(ImageFilter.GaussianBlur(S * .045)))
d = ImageDraw.Draw(im)

SKIN, DARK, INK = "#ff7d5c", "#d95a3d", "#1c2344"
for q in (-1, 1):
    d.line([(S * (.5 + q * .2), S * .53), (S * (.5 + q * .305), S * .405)], fill=SKIN, width=int(S * .062))
    d.ellipse(at(.5 + q * .31, .398, .045), fill=DARK)
    d.ellipse(at(.5 + q * .11, .787, .075, .7), fill=DARK)
leaf = Image.new("RGBA", (S, S))
ImageDraw.Draw(leaf).ellipse(at(.5, .5, .1, .42), fill="#7bd389")
leaf = leaf.rotate(32)
im.paste(leaf, (int(S * .07), int(-S * .24)), leaf)
d.ellipse(at(.5, .55, .235), fill=SKIN)
light = Image.new("L", (S, S))
ImageDraw.Draw(light).ellipse(at(.42, .44, .1), fill=90)
im.paste("#ffd0b8", mask=light.filter(ImageFilter.GaussianBlur(S * .04)))
d = ImageDraw.Draw(im)
for q in (-1, 1):
    d.ellipse(at(.5 + q * .078, .53, .03, 1.7), fill=INK)
    d.ellipse(at(.5 + q * .078 + .009, .507, .011), fill="#ffffff")
    d.ellipse(at(.5 + q * .148, .603, .03, .65), fill="#ff9f92")
d.pieslice(at(.5, .607, .07), 0, 180, fill=INK)
d.pieslice(at(.5, .616, .05), 0, 180, fill="#8a2140")
for size in (192, 512):
    im.resize((size, size), Image.LANCZOS).save(f"site/icon-{size}.png", optimize=True)
