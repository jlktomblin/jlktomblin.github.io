"""Render assets/og.png (1200x630). Pillow only. Run: python tools/make_og.py"""
import math, os
from PIL import Image, ImageDraw, ImageFont, ImageChops

S = 3                      # supersample
W, H = 1200, 630
BG, INK, GOLD = (11, 11, 12), (237, 230, 214), (201, 162, 75)
F = r"C:\Windows\Fonts"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def font(name, px): return ImageFont.truetype(os.path.join(F, name), int(px * S))
def mix(c, a): return tuple(int(BG[i] + (c[i] - BG[i]) * a) for i in range(3))

img = Image.new("RGB", (W * S, H * S), BG)
d = ImageDraw.Draw(img)
def P(x, y): return (x * S, y * S)
def line(pts, col=INK, w=1.0): d.line([P(*p) for p in pts], fill=col, width=max(1, round(w * S)), joint="curve")
def circ(cx, cy, r, col=INK, w=1.0):
    d.ellipse([P(cx - r, cy - r), P(cx + r, cy + r)], outline=col, width=max(1, round(w * S)))
def arc(cx, cy, r, a0, a1, col, w=1.0):
    d.arc([P(cx - r, cy - r), P(cx + r, cy + r)], a0, a1, fill=col, width=max(1, round(w * S)))

def tracked(x, y, text, fnt, col, track=0.0, draw=True):
    """Draw text with letter-spacing; returns end x (css px)."""
    for ch in text:
        if draw: d.text(P(x, y), ch, font=fnt, fill=col)
        x += fnt.getlength(ch) / S + track
    return x
def twidth(text, fnt, track): return tracked(0, 0, text, fnt, INK, track, draw=False)

# ---- frame with corner ticks ------------------------------------------------
m = 22
d.rectangle([P(m, m), P(W - m, H - m)], outline=mix(INK, .35), width=S)
d.rectangle([P(m + 6, m + 6), P(W - m - 6, H - m - 6)], outline=mix(INK, .16), width=S)
for (x, y, sx, sy) in [(m, m, 1, 1), (W - m, m, -1, 1), (m, H - m, 1, -1), (W - m, H - m, -1, -1)]:
    line([(x - sx * 8, y), (x + sx * 26, y)], GOLD, 1.4)
    line([(x, y - sy * 8), (x, y + sy * 26)], GOLD, 1.4)
for i in range(1, 24):                      # engraved ruler ticks on top/bottom rails
    x = m + 40 + i * (W - 2 * m - 80) / 24
    L = 7 if i % 6 == 0 else 3.5
    line([(x, m), (x, m + L)], mix(INK, .5), .8)
    line([(x, H - m), (x, H - m - L)], mix(INK, .5), .8)

# ---- emblem -----------------------------------------------------------------
cx, cy = 292, 300
# wheels
circ(cx, cy, 168, mix(INK, .55), 1.0)
circ(cx, cy, 160, mix(INK, .30), .7)
circ(cx, cy, 128, mix(INK, .22), .7)
for k in range(120):                        # toothed rim between 168 and 176
    a = math.radians(k * 3)
    r1, r2 = 168, 168 + (8 if k % 5 == 0 else 4)
    line([(cx + r1 * math.cos(a), cy + r1 * math.sin(a)), (cx + r2 * math.cos(a), cy + r2 * math.sin(a))], mix(INK, .6), .8)
# spokes between wheels
for k in range(24):
    a = math.radians(k * 15 + 7.5)
    line([(cx + 128 * math.cos(a), cy + 128 * math.sin(a)), (cx + 160 * math.cos(a), cy + 160 * math.sin(a))], mix(INK, .22), .7)
# gold dashed halo + ticks
HR = 206
for k in range(72):
    arc(cx, cy, HR, k * 5 + 0.5, k * 5 + 3.2, GOLD, 1.3)
for k in range(0, 360, 10):
    a = math.radians(k); L = 14 if k % 90 == 0 else (9 if k % 30 == 0 else 5)
    line([(cx + (HR + 6) * math.cos(a), cy + (HR + 6) * math.sin(a)), (cx + (HR + 6 + L) * math.cos(a), cy + (HR + 6 + L) * math.sin(a))], GOLD, 1.2 if k % 30 == 0 else .8)

# eye geometry
A, B, PW = 138, 66, 1.7
def lid(t, sgn):   # t in [-1,1]
    return cy + sgn * B * (1 - abs(t) ** PW) ** 1.0
ts = [i / 80 * 2 - 1 for i in range(81)]
upper = [(cx + t * A, lid(t, -1)) for t in ts]
lower = [(cx + t * A, cy + 0.82 * B * (1 - abs(t) ** PW)) for t in ts]
poly = upper + lower[::-1]
mask = Image.new("L", img.size, 0); md = ImageDraw.Draw(mask)
md.polygon([P(*p) for p in poly], fill=255)
ir = 50
md.ellipse([P(cx - ir, cy - ir), P(cx + ir, cy + ir)], fill=0)
hatch = Image.new("RGB", img.size, BG); hd = ImageDraw.Draw(hatch)
for k in range(-60, 60):                    # diagonal hatching, denser toward corners
    x0 = cx + k * 4.2
    hd.line([P(x0 - 40, cy + 80), P(x0 + 40, cy - 80)], fill=mix(INK, .75), width=S)
hatch2 = Image.new("RGB", img.size, BG); h2 = ImageDraw.Draw(hatch2)
for k in range(-60, 60):                    # cross-hatch near the upper lid only
    x0 = cx + k * 4.2
    h2.line([P(x0 + 40, cy + 80), P(x0 - 40, cy - 80)], fill=mix(INK, .75), width=S)
upmask = Image.new("L", img.size, 0); ud = ImageDraw.Draw(upmask)
ud.polygon([P(*p) for p in upper + [(cx + A, cy - 22), (cx - A, cy - 22)]], fill=255)
hatch.paste(hatch2, mask=upmask.point(lambda v: v))   # cross-hatch under the upper lid
img.paste(hatch, mask=ImageChops.multiply(mask, Image.new("L", img.size, 235)))
d = ImageDraw.Draw(img)
# lid outlines (double on top) + lashes/rays
line(upper, INK, 1.6); line(lower, INK, 1.2)
line([(x, y - 7 - 4 * (1 - abs((x - cx) / A))) for x, y in upper], mix(INK, .6), .8)
for k in range(-14, 15):
    t = k / 14.5
    x, y = cx + t * A * .9, lid(t * .9, -1)
    a = -math.pi / 2 + t * 0.9
    L = 18 + 22 * (1 - abs(t))
    line([(x, y - 12), (x + L * math.cos(a), y - 12 + L * math.sin(a))], GOLD if k % 7 == 0 else mix(INK, .55), .9)
# iris
circ(cx, cy, ir, INK, 1.6); circ(cx, cy, ir - 5, mix(INK, .5), .8); circ(cx, cy, 21, INK, 1.4)
for k in range(0, 360, 4):
    a = math.radians(k); r1 = 24; r2 = ir - 6 if k % 8 == 0 else ir - 14
    line([(cx + r1 * math.cos(a), cy + r1 * math.sin(a)), (cx + r2 * math.cos(a), cy + r2 * math.sin(a))], mix(INK, .8), .7)
d.ellipse([P(cx - 20, cy - 20), P(cx + 20, cy + 20)], fill=BG)
circ(cx, cy, 21, INK, 1.6)
for k in range(0, 360, 45):                 # pupil reticle
    a = math.radians(k)
    line([(cx + 21 * math.cos(a), cy + 21 * math.sin(a)), (cx + 29 * math.cos(a), cy + 29 * math.sin(a))], GOLD, 1.0)
d.rectangle([P(cx - 8, cy - 11), P(cx - 3, cy - 6)], fill=GOLD)   # glint
# crosshair axes outside the eye
line([(cx - 232, cy), (cx - 150, cy)], mix(INK, .4), .8)
line([(cx + 150, cy), (cx + 232, cy)], mix(INK, .4), .8)

# contour lines below
for j in range(5):
    y0 = 538 + j * 7
    pts = []
    for i in range(0, 241):
        x = cx - 190 + i * (380 / 240)
        dx = (x - cx) / 190
        amp = (1 - dx * dx) ** .5 * (7 - j)
        pts.append((x, y0 + amp * math.sin(i / 240 * 9 + j * .9) * .5 + (-4 + 2 * j) * (1 - dx * dx)))
    line(pts, GOLD if j == 2 else mix(INK, .62 - j * .08), 1.0 if j == 2 else .8)

# ---- text -------------------------------------------------------------------
TX = 566
mono = font("consola.ttf", 13); mono_s = font("consola.ttf", 12.5)
serif = font("pala.ttf", 84); ital = font("palai.ttf", 44)
tracked(TX, 92, "SIGNAL DETECTED · SOUTHWESTERN ONTARIO", mono, GOLD, 2.4)
line([(TX, 120), (TX + 56, 120)], GOLD, 1.2)
tracked(TX - 4, 150, "Do not be", serif, INK, -1)
tracked(TX - 4, 238, "afraid.", serif, INK, -1)
tracked(TX, 352, "It\u2019s just a resume.", ital, mix(INK, .88), 0)
line([(TX, 430), (1140, 430)], mix(INK, .45), .8)
for i in range(0, 19):
    line([(TX + i * (1140 - TX) / 18, 430), (TX + i * (1140 - TX) / 18, 434 if i % 3 else 438)], mix(INK, .45), .8)

def wrapped(text, fnt, track, maxw, y, col, lh):
    parts = text.split(" · "); cur = ""
    for p in parts:
        t = p if not cur else cur + " · " + p
        if twidth(t, fnt, track) > maxw and cur:
            tracked(TX, y, cur, fnt, col, track); y += lh; cur = p
        else: cur = t
    tracked(TX, y, cur, fnt, col, track); return y + lh
y = wrapped("JONATHAN TOMBLIN · ENVIRONMENTAL MANAGEMENT · UNIVERSITY OF GUELPH", mono_s, 1.2, 574, 456, INK, 22)
wrapped("FIELD AGRONOMY · LIDAR & GIS · PYTHON · NEXT: EXCESS SOIL CO-OP, AMRIZE", mono_s, 1.2, 574, y + 8, GOLD, 22)

out = img.resize((W, H), Image.LANCZOS)
os.makedirs(os.path.join(ROOT, "assets"), exist_ok=True)
out.save(os.path.join(ROOT, "assets", "og.png"), optimize=True)
print("ok", out.size)
