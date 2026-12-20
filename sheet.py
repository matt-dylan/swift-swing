
import json, os, sys
from PIL import Image, ImageDraw
import raster

BG = (11, 16, 32)
CELL_W, CELL_H = 176, 160          # on-screen cell size for the 220x200 viewBox
LBL = 16

def cell(svg, w=CELL_W, h=CELL_H):
    if svg is None:
        return Image.new('RGB', (w, h), BG)
    # frames.mjs emits the renderer's *inner* markup, but Raster wants a whole
    # <svg> document to read the viewBox from. Wrap it, render at 3x, then
    # downsample so the stick figures stay smooth at cell size.
    doc = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -20 220 200"'
           ' width="220" height="200">' + svg + '</svg>')
    r = raster.Raster(doc, scale=3, bg=BG)
    return r.img.resize((w, h), Image.LANCZOS)

def sheet(ex, phases=None, outdir='unsloth-tmp/sheets', tag=''):
    fr = ex['frames'] if phases is None else [ex['frames'][i] for i in phases]
    has_front = any(f['front'] for f in fr)
    cols = len(fr)
    W = cols * CELL_W + 12
    H = 30 + (2 if has_front else 1) * (CELL_H + LBL) + 8
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    d.text((8, 8), f"{ex['name']}   {ex['n']} keyframes · seg {ex['seg']}ms · cycle {ex['cyc']}ms {tag}", fill=(251, 191, 36))
    y0 = 26
    for i, f in enumerate(fr):
        x = 6 + i * CELL_W
        pct = f['ph'] * 100
        d.text((x + 4, y0), f"{pct:5.1f}%  t={f['t']}ms", fill=(148, 163, 184))
        im.paste(cell(f['side']), (x, y0 + LBL))
        if has_front:
            d.text((x + 4, y0 + LBL + CELL_H + 2), 'front', fill=(100, 116, 139))
            im.paste(cell(f['front']), (x, y0 + LBL + CELL_H + LBL))
    os.makedirs(outdir, exist_ok=True)
    p = os.path.join(outdir, ex['id'] + tag + '.png')
    im.save(p)
    return p

if __name__ == '__main__':
    data = json.load(open('unsloth-tmp/frames-out.json'))
    ids = sys.argv[1:] or [e['id'] for e in data]
    for ex in data:
        if ex['id'] in ids:
            print(sheet(ex))
