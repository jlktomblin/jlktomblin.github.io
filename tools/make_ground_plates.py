"""Plates for the #ground grid (assets/plates/g-<photo>-<W>x<H>.png), without a browser.
A Pillow/numpy port of the grade, palette and ordered dither in tools/plates_core.js.
One PNG pixel = one art pixel; js/plates.js picks the size that fits the cell (data-fit).
The HD plates (HD, SKI below) are drawn at 1 CSS px per art pixel; SPECS are the older, coarser sizes.
Usage: python tools/make_ground_plates.py          (all plates)
       python tools/make_ground_plates.py --hd     (HD plates only)"""
import os, re, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = open(os.path.join(ROOT, 'tools', 'plates_core.js'), encoding='utf-8').read()

PORTRAIT = [(172, 232), (210, 290), (240, 322)]
LAND = [(364, 232), (440, 290), (494, 322)]
# photo: (file, sizes, source window (x0,y0,x1,y1) to crop inside, horizontal position of the crop 0..1)
SPECS = {
    # tall sizes: the Training column can make row A much taller than a portrait
    'trinity': ('ireland-trinity', PORTRAIT + [(172, 330), (210, 390), (172, 480), (210, 460)], (130, 50, 1160, 1450), .5),
    'abbey':   ('ireland-howth-abbey', PORTRAIT, (0, 20, 1200, 1600), .5),
    'martello':('ireland-martello-tower', PORTRAIT, (0, 20, 1200, 1600), 1),
    'lion':    ('cape-town-lions-head', PORTRAIT, (0, 230, 900, 1200), 0),
    'lionland':('cape-town-lions-head', LAND, (0, 110, 1600, 1150), 0),
    # tall sizes: "Off the clock" can outgrow the lake on narrow desktops
    'lake':    ('lake-sunset', LAND + [(364, 340), (440, 380)], (0, 140, 1600, 1200), .75),
}

def table(name):
    body = re.search(r'const %s=\{(.*?)\};\n' % name, CORE, re.S).group(1)
    return dict(re.findall(r"'([\w.-]+\.jpg)':(\{[^}]*\}|'[^']*')", body))

HAND = {k: v.strip("'").split() for k, v in table('HAND').items()}
CFG = {k: {a: float(b) for a, b in re.findall(r'(\w+):([\d.]+)', v)} for k, v in table('CFG').items()}

def sstep(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def lum(c):
    return .2126 * c[..., 0] + .7152 * c[..., 1] + .0722 * c[..., 2]

def mix(c, target, w):
    return c + (np.array(target) - c) * w[..., None]

def grade(P, cf, sat_k=1.0, shadow=0.0):
    """sat_k scales the saturation boost, shadow lifts dark tones; the defaults give the old look."""
    h, w = P.shape[:2]
    # unsharp: 3x3 box, edge cells averaged over the neighbours that exist
    pad = np.pad(P, ((1, 1), (1, 1), (0, 0)))
    one = np.pad(np.ones((h, w, 1)), ((1, 1), (1, 1), (0, 0)))
    box = lambda a: sum(a[y:y + h, x:x + w] for y in range(3) for x in range(3))
    S = P + .7 * (P - box(pad) / box(one))
    hist = np.bincount(np.minimum(127, (lum(P) * 128).astype(int)).ravel(), minlength=128)
    n = w * h
    lo = int(np.argmax(np.cumsum(hist) > n * .015))
    hi = 127 - int(np.argmax(np.cumsum(hist[::-1]) > n * .01))
    l0 = lo / 128
    l1 = max(l0 + .15, (hi + 1) / 128)
    c = np.clip((S - l0) / (l1 - l0), 0, 1)
    c = np.where(c < .5, .5 * (2 * np.minimum(c, .5)) ** 1.3, 1 - .5 * (2 * (1 - np.maximum(c, .5))) ** 1.3)
    c = c + cf['lift'] * (1 - c) * (1 - sstep(0, .4, c))
    c = c + shadow * (1 - c) ** 2 * sstep(0, .12, c)
    L = lum(c)[..., None]
    chroma = c.max(2) - c.min(2)
    sat = ((1.45 + 1.1 * (1 - np.clip(chroma * 2.2, 0, 1))) * cf['s'])[..., None]
    sat = 1 + (sat - 1) * sat_k
    c = L + (c - L) * sat
    r, g, b = c[..., 0].copy(), c[..., 1].copy(), c[..., 2].copy()
    green = (g > r * 1.05) & (g > b * 1.05)
    blue = ~green & (b > r) & (b > g * 1.02)
    b = np.where(green, b + (g - b) * .22, np.where(blue, b + .08, b))
    r = np.where(green, r * .88, np.where(blue, r * .9, r))
    c = np.clip(np.dstack([r, g, b]), 0, 1)
    L = lum(c)
    sk = sstep(.01, .07, c[..., 2] - c[..., 0]) * sstep(.4, .6, L)
    pull = 1 - cf['pull'] * sk * sstep(.55, .92, L)
    k = 1 + (cf['sky'] - 1) * .6 * sk
    s = c * pull[..., None]
    L2 = lum(s)[..., None]
    s = L2 + (s - L2) * k[..., None]
    s[..., 2] += .06 * sk
    s[..., 0] *= 1 - .12 * sk
    s = np.clip(s, 0, 1)
    c = np.where((sk > 0)[..., None], s, c)
    L = np.where(sk > 0, lum(c), L)
    wg = 1 - .85 * sk
    ws = (1 - sstep(0, .5, L)) * .42
    wh = sstep(.55, 1, L) * .28 * (1 - (1 - cf['warm']) * sk) * wg
    c = mix(c, (.16, .10, .52), ws)
    c = c + np.dstack([(1 - c[..., 0]) * wh * .55, (.80 - c[..., 1]) * wh, (.42 - c[..., 2]) * wh])
    c = mix(c, (.03, .02, .07), 1 - sstep(0, .13, L))
    return np.clip(c, 0, 1)

PAIR, DEAD, AMP = .3, .18, .6

def oklab(c):
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
    M2 = np.array([[.2104542553, .793617785, -.0040720468], [1.9779984951, -2.428592205, .4505937099], [.0259040371, .7827717662, -.808675766]])
    return np.cbrt(c @ M1.T) @ M2.T

B4 = np.array([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]).reshape(4, 4)
def dither(c, pal, pair=PAIR, dead=DEAD, amp=AMP):
    h, w = c.shape[:2]
    q = oklab(c)
    PL = oklab(pal / 255)
    d = ((q[:, :, None, :] - PL[None, None]) ** 2 * np.array([.52, 3.4, 3.4])).sum(3)
    order = np.argsort(d, axis=2, kind='stable')
    b1, b2 = order[..., 0], order[..., 1]
    c1 = PL[b1]
    e = PL[b2] - c1
    ln = (e ** 2).sum(2)
    t = np.clip(((q - c1) * e).sum(2) / np.maximum(ln, 1e-12), 0, 1)
    t = np.where(t < dead, 0, np.where(t > 1 - dead, 1, t))
    th = (np.tile(B4, (h // 4 + 1, w // 4 + 1))[:h, :w] + .5) / 16
    second = (ln > 1e-9) & (np.sqrt(ln) < pair) & (t > (th - .5) * amp + .5)
    return np.where(second, b2, b1)

def crop_box(win, ar, pos):
    x0, y0, x1, y1 = win
    w, h = x1 - x0, y1 - y0
    if w / h > ar:
        nw = h * ar
        x = x0 + (w - nw) * pos
        return (x, y0, x + nw, y1)
    nh = w / ar
    y = y0 + (h - nh) * .5
    return (x0, y, x1, y + nh)

def render(photo, box, gw, gh):
    img = Image.open(os.path.join(ROOT, 'assets', 'photos', photo + '.jpg')).convert('RGB')
    big = img.resize((gw * 2, gh * 2), Image.LANCZOS, box=box)
    P = np.asarray(big.resize((gw, gh), Image.BOX), dtype=float) / 255
    pal = np.array([[int(x[i:i + 2], 16) for i in (0, 2, 4)] for x in HAND[photo + '.jpg']], dtype=float)
    idx = dither(grade(P, CFG[photo + '.jpg']), pal)
    out = Image.fromarray(idx.astype(np.uint8), 'P')
    out.putpalette(pal.astype(np.uint8).ravel().tolist())
    return out

# HD plates: twice the art pixels, calmer dither, more colours so the subjects read at once
HD_SIZES = [(228, 304), (264, 352), (300, 400), (360, 480), (440, 587)]
HD = {  # name: (photo, source window)
    'trinity': ('ireland-trinity', SPECS['trinity'][2]),
    'abbey':   ('ireland-howth-abbey', SPECS['abbey'][2]),
    'lion':    ('cape-town-lions-head', (0, 360, 630, 1200)),
    'lakeport': ('lake-sunset', (700, 0, 1600, 1200)),
}
SKI = {  # name: (size, source box)
    'g-ski-450x413': ((450, 413), (0, 455, 1200, 1555)),
    'g-ski-540x495': ((540, 495), (0, 455, 1200, 1555)),
    'g-ski-720x660': ((720, 660), (0, 455, 1200, 1555)),
    'ski-short-hd': ((720, 660), (0, 455, 1200, 1555)),
    'ski-tall-hd':  ((440, 640), (195, 420, 1005, 1598)),
}
TUNE = {'pair': .2, 'dead': .24, 'amp': .5}
EXTRA = 30   # adaptive colours added to the HAND palette

def render_hd(photo, box, gw, gh):
    img = Image.open(os.path.join(ROOT, 'assets', 'photos', photo + '.jpg')).convert('RGB')
    big = img.resize((gw * 2, gh * 2), Image.LANCZOS, box=box)
    P = np.asarray(big.resize((gw, gh), Image.BOX), dtype=float) / 255
    c = grade(P, CFG[photo + '.jpg'], sat_k=.6, shadow=.07)
    hand = [[int(x[i:i + 2], 16) for i in (0, 2, 4)] for x in HAND[photo + '.jpg']]
    q = Image.fromarray((c * 255 + .5).astype(np.uint8), 'RGB').quantize(EXTRA, method=Image.MEDIANCUT, kmeans=EXTRA)
    extra = np.array(q.getpalette()[:EXTRA * 3]).reshape(-1, 3).tolist()
    pal = np.array(hand + extra, dtype=float)
    # in bands of 64 rows (a multiple of the 4x4 matrix) to keep memory small
    idx = np.concatenate([dither(c[y:y + 64], pal, **TUNE) for y in range(0, gh, 64)])
    out = Image.fromarray(idx.astype(np.uint8), 'P')
    out.putpalette(pal.astype(np.uint8).ravel().tolist())
    return out

def save(img, name):
    # a new image from pixel indices only: no EXIF or other metadata
    dst = os.path.join(ROOT, 'assets', 'plates', name + '.png')
    img.save(dst, optimize=True)
    print(os.path.basename(dst), os.path.getsize(dst))

def make_hd():
    for key, (photo, win) in HD.items():
        for gw, gh in HD_SIZES:
            save(render_hd(photo, crop_box(win, gw / gh, .5), gw, gh), 'g-%s-%dx%d' % (key, gw, gh))
    for name, ((gw, gh), box) in SKI.items():
        save(render_hd('night-ski', box, gw, gh), name)

if __name__ == '__main__':
    if '--hd' in sys.argv:
        make_hd()
        sys.exit()
    for key, (photo, sizes, win, pos) in SPECS.items():
        for gw, gh in sizes:
            # a new image from pixel indices only: no EXIF or other metadata
            dst = os.path.join(ROOT, 'assets', 'plates', 'g-%s-%dx%d.png' % (key, gw, gh))
            render(photo, crop_box(win, gw / gh, pos), gw, gh).save(dst, optimize=True)
            print(os.path.basename(dst), os.path.getsize(dst))
    make_hd()
