#!/usr/bin/env python3
"""Compose captioned App Store screenshots (1290x2796) from the raw app captures.

  python3 tools/make_store_shots.py

Reads docs/store/raw/*.png  (raw captures from the real app at 430x932 @3x)
Writes docs/store/NN-name.png  — dark amber theme, headline + subline, the
screenshot scaled to fit below.  Re-run after UI changes (see docs/SELLING.md).
"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'docs', 'store', 'raw')
OUT = os.path.join(ROOT, 'docs', 'store')

W, H = 1290, 2796
BG = (20, 17, 12)
INK = (248, 250, 252)
AMBER = (251, 191, 36)
MUTED = (201, 188, 166)
AVENIR = '/System/Library/Fonts/Avenir Next.ttc'   # face 0 = Bold, 2 = Demi Bold, 5 = Medium

SHOTS = [
    ('01-setup', '01-workout-setup.png',
     ['Kettlebell workouts', 'that run themselves'],
     'Pick a muscle group and a time — the app builds the session and runs it hands-free.'),
    ('02-work', '02-two-angles.png',
     ['Every move,', 'two angles'],
     '29 kettlebell exercises with animated form — a side view and a 3/4 front view.'),
    ('03-rest', '03-hands-free.png',
     ['Hands-free from', 'start to finish'],
     'Voice calls the next move, bells and beeps keep the pace, and Up Next gets you set.'),
    ('04-library', '04-learn-the-moves.png',
     ['Learn the moves', 'before you load them'],
     '29 exercises · 4 muscle groups · 3 levels — with a coaching cue and both sides.'),
]


def font(face, size):
    return ImageFont.truetype(AVENIR, size, index=face)


def wrap(draw, text, fnt, max_w):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=fnt) <= max_w or not cur:
            cur = t
        else:
            lines.append(cur); cur = w
    if cur:
        lines.append(cur)
    return lines


def rounded(img, rad):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.size[0] - 1, img.size[1] - 1), rad, fill=255)
    out = Image.new('RGBA', img.size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def glow(base):
    """Soft amber halo behind the headline."""
    g = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    d.ellipse((-350, -520, 1100, 620), fill=(251, 191, 36, 42))
    g = g.filter(ImageFilter.GaussianBlur(180))
    base.alpha_composite(g)


def compose(raw_name, out_name, head, sub):
    base = Image.new('RGBA', (W, H), BG + (255,))
    glow(base)
    d = ImageDraw.Draw(base)
    fh, fs = font(0, 104), font(2, 46)

    # --- headline block (centred) ---
    y = 190
    for ln in head:
        w = d.textlength(ln, font=fh)
        d.text(((W - w) / 2, y), ln, font=fh, fill=INK)
        y += 116
    y += 18
    for ln in wrap(d, sub, fs, 1090):
        w = d.textlength(ln, font=fs)
        d.text(((W - w) / 2, y), ln, font=fs, fill=MUTED)
        y += 58
    # small amber rule under the text block
    d.rounded_rectangle((W / 2 - 46, y + 28, W / 2 + 46, y + 34), 3, fill=AMBER)

    # --- the screenshot card, bottom-anchored ---
    raw = Image.open(os.path.join(RAW, raw_name + '.png')).convert('RGBA')
    top = y + 92
    max_h = H - top
    max_w = W - 2 * 110
    s = min(max_w / raw.width, max_h / raw.height)
    sw, sh = int(raw.width * s), int(raw.height * s)
    shot = raw.resize((sw, sh), getattr(Image, 'Resampling', Image).LANCZOS)
    shot = rounded(shot, 56)
    x, yy = (W - sw) // 2, H - sh
    # shadow + hairline border
    sh_layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh_layer).rounded_rectangle((x + 6, yy + 16, x + sw - 6, H + 30), 56, fill=(0, 0, 0, 150))
    base.alpha_composite(sh_layer.filter(ImageFilter.GaussianBlur(28)))
    base.alpha_composite(shot, (x, yy))
    d = ImageDraw.Draw(base)
    d.rounded_rectangle((x, yy, x + sw - 1, yy + sh - 1), 56, outline=(74, 58, 34, 255), width=3)

    base.convert('RGB').save(os.path.join(OUT, out_name), optimize=True)
    return os.path.join(OUT, out_name)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for raw_name, out_name, head, sub in SHOTS:
        print(compose(raw_name, out_name, head, sub))
