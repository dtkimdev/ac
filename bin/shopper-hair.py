#!/usr/bin/env python3
"""Round 13: install a Shopper (bot 11) hairstyle. Variants live in design/shopper-hair/<a|b|c>/ :
   f11.png / w11.png (front and back bust, same 137x229 format as the other bots), heads.png (6 turn-head cells, 220x232 each: back, 3/4 back, side, 3/4 front, front, chat 3/4).
   a = smooth chin-length bob with side-swept bangs, b = short layered cut tucked behind the ears, c = high ponytail with blunt bangs.
Usage: python3 bin/shopper-hair.py a|b|c      (rewrites bots/front/f11.png, bots/back/w11.png, row 11 of bots/turning/turn-heads.webp, cell 11 of bots/walking/walk-side.webp)
Run it on the same checkout twice with different letters: it only replaces row 11, so it is safe to switch."""
import json, os, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ART = f'{ROOT}/public/office2d/art/'
ROW = 11
def main(v):
    src = f'{ROOT}/design/shopper-hair/{v}/'
    L = json.load(open(ART + 'layout.json')); T = L['turn']; hw, hh = T['head']
    f, w, heads = (Image.open(src + n).convert('RGBA') for n in ('f11.png', 'w11.png', 'heads.png'))
    f.save(ART + 'bots/front/f11.png'); w.save(ART + 'bots/back/w11.png')
    atlas = Image.open(ART + 'bots/turning/turn-heads.webp').convert('RGBA')
    atlas.paste(Image.new('RGBA', (atlas.width, hh), (0, 0, 0, 0)), (0, ROW * hh)); atlas.paste(heads, (0, ROW * hh), heads)
    atlas.save(ART + 'bots/turning/turn-heads.webp', quality=95, method=6, exact=True)
    # walk-side cell: back torso below the neck + the side head (column 2), as portable/art/heads-fix.js does
    ws = L['walkSide']; cw, ch = ws['cell']; side = Image.open(ART + 'bots/walking/walk-side.webp').convert('RGBA')
    s = L['sprites'][ROW]; sp = T['sprites'][ROW]
    ox = ROW * cw + (cw - s['w']) / 2; oy = ch - s['h']; cut = sp['neck'] - 6
    side.paste(Image.new('RGBA', (cw, ch), (0, 0, 0, 0)), (ROW * cw, 0))
    tor = w.crop((0, cut, w.width, w.height)); side.alpha_composite(tor, (round(ox), round(oy + cut)))
    k = T['headScale'] / 0.78; ax, ay = T['anchor']; nx = ox + s['w'] * sp['axb'] + 4; ny = oy + sp['neck'] + 6
    h2 = heads.crop((2 * hw, 0, 3 * hw, hh)); h2 = h2.resize((round(hw * k), round(hh * k)), Image.LANCZOS)
    side.alpha_composite(h2, (round(nx - ax * k), round(ny - ay * k)))
    side.save(ART + 'bots/walking/walk-side.webp', quality=95, method=6, exact=True)
    print('Shopper hair', v, 'installed')
if __name__ == '__main__':
    if len(sys.argv) != 2 or sys.argv[1] not in 'abc' or len(sys.argv[1]) != 1: sys.exit(__doc__)
    main(sys.argv[1])
