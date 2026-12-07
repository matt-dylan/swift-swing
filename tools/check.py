"""Verify + eyeball authored keyframes without opening a browser.

Run `python3 tools/check.py` to audit every exercise in poses.ALL (bone
lengths, floor penetration, ankle reach, hand-on-handle). Exits non-zero
if anything fails.
"""
import math, sys
from rig import *
import rig

CW, CH = 2.0, 4.0          # units per character (x, y) -- keeps aspect ~1:1


def raster(frame, w=220, h=180):
    """Rasterise one projected frame into a char grid."""
    g = [[' '] * (int(w / CW) + 1) for _ in range(int(h / CH) + 1)]

    def put(p, ch, over=True):
        x, y = p
        c, r = int(round(x / CW)), int(round(y / CH))   # frames are SVG coords (y down)
        if 0 <= r < len(g) and 0 <= c < len(g[0]):
            if over or g[r][c] == ' ':
                g[r][c] = ch

    def line(a, b, ch):
        n = max(2, int(math.hypot(b[0] - a[0], b[1] - a[1])) + 1)
        for i in range(n + 1):
            u = i / n
            put((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u), ch)

    for i in range(0, len(frame['legsF']) - 2, 2):
        line((frame['legsF'][i], frame['legsF'][i + 1]),
             (frame['legsF'][i + 2], frame['legsF'][i + 3]), '.')
    for i in range(0, len(frame['legsB']) - 2, 2):
        line((frame['legsB'][i], frame['legsB'][i + 1]),
             (frame['legsB'][i + 2], frame['legsB'][i + 3]), ',')
    line(frame['spine'][0], frame['spine'][1], '#')
    for key in ('armsB', 'armsF'):
        a = frame[key]
        for i in range(0, len(a), 2):
            if i + 3 < len(a):
                line((a[i], a[i + 1]), (a[i + 2], a[i + 3]), 'o' if key == 'armsF' else 'x')
    hx, hy = frame['head']
    r = int(9.0 / CW)
    for dy in range(-int(9.0 / CH) - 1, int(9.0 / CH) + 2):
        for dx in range(-r, r + 1):
            if (dx * CW) ** 2 + (dy * CH) ** 2 <= 81:
                put((hx + dx * CW, hy + dy * CH), 'H')
    if 'kb' in frame:
        kx, ky = frame['kb']
        rr = int(KB_R / CW)
        for dy in range(-rr, rr + 1):
            for dx in range(-rr, rr + 1):
                if dx * dx + dy * dy <= rr * rr:
                    put((kx + dx * CW, ky + dy * CH), '@')
    # floor
    for c in range(len(g[0])):
        if g[-1][c] == ' ':
            g[-1][c] = '-'
    return ['' + ''.join(row).rstrip() for row in g]


def show(name, frames, view='side', cols=3):
    """Side-by-side ASCII of every keyframe of one exercise."""
    pages = []
    for i, fr in enumerate(frames):
        pages.append((i, raster(fr[view])))
    per = cols
    for start in range(0, len(pages), per):
        chunk = pages[start:start + per]
        rows = max(len(p[1]) for p in chunk)
        out = []
        for r in range(rows):
            cells = []
            for _, grid in chunk:
                cells.append((grid[r] if r < len(grid) else '').ljust(int(220 / CW) + 1))
            out.append('  |  '.join(cells))
        print('=== %s / %s  frames %s ===' % (name, view,
              ','.join(str(i) for i, _ in chunk)))
        print('\n'.join(out))
        print()


def audit(name, frames):
    """Numeric accuracy checks on the SOLVED 3D joints."""
    bad = []
    for i, sp in enumerate(frames):
        J = frames_of(sp)
        for side in ('F', 'B'):
            sho, elb, wri = J['arms'][side]
            for a, b, L, lbl in ((sho, elb, A_UARM, 'upper arm'),
                                 (elb, wri, A_FARM, 'forearm')):
                d = vlen(vsub(b, a))
                if abs(d - L) > 0.05:
                    bad.append('f%d %s %s len %.2f != %.2f' % (i, side, lbl, d, L))
            hip, knee, ank, toe = J['legs'][side]
            for a, b, L, lbl in ((hip, knee, A_THIGH, 'thigh'),
                                 (knee, ank, A_SHANK, 'shank'),
                                 (ank, toe, A_FOOT, 'foot')):
                d = vlen(vsub(b, a))
                if abs(d - L) > 0.05:
                    bad.append('f%d %s %s len %.2f != %.2f' % (i, side, lbl, d, L))
            if ank[1] < -0.01:
                bad.append('f%d %s ankle below floor %.1f' % (i, side, ank[1]))
            if toe[1] < -0.01:
                bad.append('f%d %s toe below floor %.1f' % (i, side, toe[1]))
            fe = (sp.get('feet') or {}).get(side)
            if fe is not None and vlen(vsub(ank, fe)) > 0.05:
                bad.append('f%d %s ankle unreachable -- foot floats by %.2f'
                           % (i, side, vlen(vsub(ank, fe))))
        if vlen(vsub(J['sho'], J['pelvis'])) - A_TRUNK > 0.05:
            bad.append('f%d trunk length' % i)
        if J['bell'] is not None:
            if J['bell'][1] < KB_R * 0.2:
                bad.append('f%d bell under the floor y=%.1f' % (i, J['bell'][1]))
            for side in ('F', 'B'):
                if side in (sp.get('grips') or {}):
                    wri = J['arms'][side][2]
                    g = sp['grips'][side]
                    want = vadd(J['bell'], g if isinstance(g, tuple) else (0, -GRIP, 0))
                    if vlen(vsub(wri, want)) > 0.6:
                        bad.append('f%d %s hand off the handle by %.2f'
                                   % (i, side, vlen(vsub(wri, want))))
    return bad


if __name__ == '__main__':
    import os
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import poses

    failures = 0
    ids = sys.argv[1:] or sorted(poses.ALL)
    for name in ids:
        fn = poses.ALL.get(name)
        if fn is None:
            print('FAIL %s: not in poses.ALL' % name)
            failures += 1
            continue
        frames = fn()
        bad = audit(name, frames)
        if bad:
            failures += 1
            print('FAIL %s (%d keyframes):' % (name, len(frames)))
            for b in bad:
                print('   ', b)
        else:
            print('ok   %s (%d keyframes)' % (name, len(frames)))

    print('\n%d/%d exercises clean' % (len(ids) - failures, len(ids)))
    sys.exit(0 if failures == 0 else 1)
