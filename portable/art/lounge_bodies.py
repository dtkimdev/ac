"""py -3.14 portable/art/lounge_bodies.py  (v1.3)  The lounge sitting pose: turn-bodies.webp frame 3 (three-quarter front) without the office
chair, in two layers per character, so a bot can sit on a pouf, lean over the chess board and move one arm:
  lounge-bodies.webp: one row per sprite row, cell 190 x 266 like the turn sheet; column 0 the legs, column 1 the upper body without its far arm.
  lounge-bodies.json: the sleeve, hand and trouser colours per row, from which the viewer draws the moving arm (public/office2d/lounge.js).
The pose is the same in every row (one base figure, recoloured), so one set of outlines fits all. Pillow + numpy."""
import json, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'office2d', 'art'); CW, CH, Q = 190, 266, 4
B = Image.open(R + '/bots/turning/turn-bodies.webp').convert('RGBA'); N = B.height // CH
LEGS = [(56, 150), (100, 150), (132, 150), (140, 157), (143, 170), (146, 190), (147.5, 208), (144, 211), (152, 217), (159.5, 227), (157, 231), (141, 231), (121, 227.5), (121.5, 213), (119.5, 209), (119.5, 178), (106, 177), (107.5, 211), (105, 213.5), (112, 221), (116.5, 231), (115, 234), (104, 236), (91, 236), (83, 231), (82, 226), (84, 213), (79.5, 210), (79.5, 178), (70, 176), (55, 167)]
TORSO = [(52, 82), (72, 88), (107, 86), (111, 97), (110.5, 101), (116, 105), (117, 118), (116, 135), (118, 149), (112, 154), (101, 158), (101.5, 163), (91, 165.5), (80, 161), (74, 157), (60, 158), (52, 152), (43, 147), (42, 138), (45, 122), (50, 108), (54, 100.5), (50, 98), (52, 86)]
HAND = [(75, 147), (88, 147), (98, 152), (102, 163), (92, 166), (80, 161), (74, 156)]  # the near hand, resting on the near knee

def mask(poly, blur=0.7):
    m = Image.new('L', (CW * Q, CH * Q), 0); ImageDraw.Draw(m).polygon([(x * Q, y * Q) for x, y in poly], fill=255)
    return np.array(m.resize((CW, CH), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))).astype(float) / 255

def heal(a, region, passes=10):  # fill see-through pixels inside `region` from their opaque neighbours (the turn sheet has hairline gaps between hood and shoulders)
    a = a.copy()
    for _ in range(passes):
        hole = region & (a[:, :, 3] < 200); ok = a[:, :, 3] >= 200
        if not hole.any(): break
        s = np.zeros(a.shape[:2] + (3,)); n = np.zeros(a.shape[:2])
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                o = np.roll(np.roll(ok, dy, 0), dx, 1); c = np.roll(np.roll(a[:, :, :3], dy, 0), dx, 1); s += c * o[:, :, None]; n += o
        f = hole & (n > 0); a[f, :3] = s[f] / n[f][:, None]; a[f, 3] = 255
    return a

mL, mT = mask(LEGS), mask(TORSO); inner = mask(TORSO, 0.1) > 0.99
out = Image.new('RGBA', (CW * 2, CH * N)); info = []
for r in range(N):
    c = np.array(B.crop((CW * 3, CH * r, CW * 4, CH * (r + 1)))).astype(float)
    med = lambda x0, y0, x1, y1: [round(float(v)) for v in np.median(c[y0:y1, x0:x1, :3][c[y0:y1, x0:x1, 3] > 200], 0)]
    pants, pdark, sleeve, shade, light, skin = med(84, 180, 102, 205), med(108, 166, 118, 174), med(50, 120, 62, 140), med(66, 128, 72, 146), med(52, 106, 64, 114), med(82, 152, 96, 160)
    # legs: the painted trousers and shoes where they show; plain trousers where the hoodie, the hands and the seat were in front
    legs = np.zeros((CH, CW, 4)); yy = np.arange(CH)[:, None, None]; g = np.clip((yy - 150) / 45, 0, 1)
    legs[:, :, :3] = (np.array(pants) * (0.72 + 0.28 * g)) * np.ones((1, CW, 1))
    show = (mL > 0.5) & (np.arange(CH)[:, None] > 167) & ~((np.arange(CW)[None] > 104) & (np.arange(CW)[None] < 121) & (np.arange(CH)[:, None] < 212)) & (c[:, :, 3] > 150)
    w = np.array(Image.fromarray((show * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6))).astype(float)[:, :, None] / 255 * show[:, :, None]
    shoe = (np.arange(CH)[:, None] > 211) & show; w[shoe] = 1
    legs[:, :, :3] = legs[:, :, :3] * (1 - w) + c[:, :, :3] * w; legs[:, :, 3] = mL * 255
    # upper body: hood, chest, near arm and hand; the far sleeve and hand are left out
    t = heal(c, inner); t[:, :, 3] = mT * 255 * (t[:, :, 3] > 100)
    sheet = lambda a: Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA')
    out.paste(sheet(legs), (0, CH * r)); out.paste(sheet(t), (CW, CH * r)); info.append({'sleeve': sleeve, 'shade': shade, 'light': light, 'skin': skin, 'pants': pants})
out.save(R + '/bots/lounge/lounge-bodies.webp' if os.path.isdir(R + '/bots/lounge') else 'lounge-bodies.webp', quality=92, method=6)
print(json.dumps(info))
