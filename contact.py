#!/usr/bin/env python3
"""Regenerate docs/exercises-contact.png: one cell per exercise (first
keyframe, side view) in a 4-column grid on the app's dark theme.

Input is unsloth-tmp/frames-out.json, produced by:  node frames.mjs 1
Run frames.mjs first whenever the exercise library changes, or the sheet
will silently go stale -- which is exactly how it drifted to 22 cells.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raster
from PIL import Image, ImageDraw, ImageFont

BG = (11, 16, 32)
CELL_W, CELL_H = 176, 160
LBL = 16
COLS = 4
FRAMES = 'unsloth-tmp/frames-out.json'
OUT = 'docs/exercises-contact.png'


def font(size=13):
    for fp in ('/System/Library/Fonts/Helvetica.ttc',
               '/System/Library/Fonts/SFNSMono.ttf',
               '/Library/Fonts/Arial.ttf',
               '/System/Library/Fonts/Menlo.ttc'):
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except OSError:
                pass
    return ImageFont.load_default()


def main():
    if not os.path.exists(FRAMES):
        sys.exit('missing %s -- run: node frames.mjs 1' % FRAMES)
    data = json.load(open(FRAMES))
    n = len(data)
    rows = (n + COLS - 1) // COLS

    f = font()
    W = COLS * CELL_W + 12
    H = rows * (CELL_H + LBL) + 30
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    d.text((8, 6), '%d exercises' % n, fill=(251, 191, 36), font=f)

    skipped = []
    for i, ex in enumerate(data):
        x = 6 + (i % COLS) * CELL_W
        y = 26 + (i // COLS) * (CELL_H + LBL)
        side = ex['frames'][0].get('side')
        if side:
            doc = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -20 220 200"'
                   ' width="220" height="200">' + side + '</svg>')
            try:
                cell = raster.Raster(doc, scale=3, bg=BG).img
                im.paste(cell.resize((CELL_W - 4, CELL_H - 4), Image.LANCZOS),
                         (x + 2, y + 2))
            except Exception:
                skipped.append(ex['id'])
        else:
            skipped.append(ex['id'])
        name = ex['name']
        if len(name) > 22:
            name = name[:20] + '..'
        d.text((x + 4, y + CELL_H + 2), name, fill=(180, 180, 180), font=f)

    im.save(OUT)
    print('wrote %s: %dx%d, %d exercises' % (OUT, W, H, n))
    if skipped:
        print('no side view rendered for:', ', '.join(skipped))


if __name__ == '__main__':
    main()
