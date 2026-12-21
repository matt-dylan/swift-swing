
"""Minimal SVG rasterizer (subset used by the kettlebell pose renderer) -> PIL Image."""
import math, re
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw

NUM = re.compile(r'-?\d*\.?\d+(?:[eE][-+]?\d+)?')

def f(v, d=0.0):
    try: return float(v)
    except (TypeError, ValueError): return d

def parse_matrix(t):
    m = [1,0,0,1,0,0]
    if not t: return m
    for name, args in re.findall(r'(translate|scale|matrix|rotate)\s*\(([^)]*)\)', t):
        a = [f(x) for x in NUM.findall(args)]
        if name == 'translate':
            tx, ty = (a + [0,0])[:2]; m = mul(m, [1,0,0,1,tx,ty])
        elif name == 'scale':
            sx, sy = (a + [1,1])[:2]; m = mul(m, [sx,0,0,sy,0,0])
        elif name == 'rotate':
            r = math.radians(a[0]); c, s = math.cos(r), math.sin(r)
            if len(a) >= 3:
                m = mul(m, [1,0,0,1,a[1],a[2]]); m = mul(m, [c,s,-s,c,0,0]); m = mul(m, [1,0,0,1,-a[1],-a[2]])
            else:
                m = mul(m, [c,s,-s,c,0,0])
        elif name == 'matrix' and len(a) == 6:
            m = mul(m, a)
    return m

def mul(a, b):  # a then b
    return [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1],
            a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
            a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]]

def apply(m, p):
    return (m[0]*p[0]+m[2]*p[1]+m[4], m[1]*p[0]+m[3]*p[1]+m[5])

def color(c, default=None):
    # Always return a 3-tuple (R,G,B); call sites append their own alpha.
    # Passing an already-parsed tuple through unchanged keeps this idempotent
    # since some call sites parse twice.
    if isinstance(c, tuple): return c[:3]
    if c in (None, 'none', ''): return default
    c = c.strip()
    if c.startswith('#'):
        h = c[1:]
        if len(h) == 3: h = ''.join(ch*2 for ch in h)
        return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
    names = {'white':(255,255,255),'black':(0,0,0),'red':(255,0,0),'cyan':(0,255,255)}
    if c in names: return names[c]
    m = re.match(r'rgba?\(([^)]+)\)', c)
    if m:
        p = [x.strip() for x in m.group(1).split(',')]
        return tuple(int(float(x)) for x in p[:3])
    return default

def opacity(el, key):
    v = el.get(key)
    return 1.0 if v is None else f(v, 1.0)

def parse_path(d):
    """returns list of subpaths; each = list of ('M'|'L'|'Q', pts)"""
    toks = re.findall(r'([MmLlQqHhVvZz])|(-?\d*\.?\d+)', d)
    out, cur, pts, cmd = [], [], [], None
    i = 0
    seq = []
    for a, b in toks:
        seq.append(a if a else b)
    j = 0
    while j < len(seq):
        t = seq[j]
        if t.isalpha():
            cmd = t; j += 1; continue
        if cmd in 'Mm':
            if cur: out.append(cur)
            cur = []; x, y = f(seq[j]), f(seq[j+1]); j += 2
            cmd = 'L' if cmd == 'M' else 'l'
            cur.append(('M', [x, y])); pts = [x, y]; continue
        if cmd in 'Ll':
            x, y = f(seq[j]), f(seq[j+1]); j += 2
            if cmd == 'l': x += pts[0]; y += pts[1]
            cur.append(('L', [x, y])); pts = [x, y]; continue
        if cmd in 'Qq':
            cx, cy, x, y = f(seq[j]), f(seq[j+1]), f(seq[j+2]), f(seq[j+3]); j += 4
            if cmd == 'q': cx += pts[0]; cy += pts[1]; x += pts[0]; y += pts[1]
            cur.append(('Q', [cx, cy, x, y])); pts = [x, y]; continue
        if cmd in 'Zz':
            j += 1; continue
        j += 1
    if cur: out.append(cur)
    return out

def flatten(sub, steps=24):
    """subpath -> list of polylines (quadratics flattened)"""
    polys, cur = [], []
    start = None
    for kind, p in sub:
        if kind == 'M':
            if len(cur) > 1: polys.append(cur)
            cur = [p]; start = p
        elif kind == 'L':
            cur.append(p)
        elif kind == 'Q':
            (x0, y0) = cur[-1]
            cx, cy, x1, y1 = p
            for i in range(1, steps+1):
                t = i/steps; u = 1-t
                cur.append((u*u*x0 + 2*u*t*cx + t*t*x1, u*u*y0 + 2*u*t*cy + t*t*y1))
    if len(cur) > 1: polys.append(cur)
    return polys

def dash_points(poly, dash, offset=0.0, step=0.6):
    """Split a polyline into 'ink' runs for an SVG dash pattern (odd entries = dash)."""
    if not dash:
        return [poly]
    segs = [max(0.05, f(x)) for x in dash]
    if not segs:
        return [poly]
    period = sum(segs)
    if period <= 0:
        return [poly]
    # cumulative distances along the polyline
    dist = [0.0]
    for a, b in zip(poly, poly[1:]):
        dist.append(dist[-1] + math.hypot(b[0]-a[0], b[1]-a[1]))
    total = dist[-1]
    if total <= 0:
        return [poly]

    def ink_at(s):
        ph = (s + offset) % period
        acc = 0.0
        for i, d in enumerate(segs):
            if ph < acc + d:
                return (i % 2) == 0
            acc += d
        return True

    def point_at(s):
        s = max(0.0, min(total, s))
        lo = 0
        while lo + 1 < len(dist) and dist[lo+1] < s:
            lo += 1
        a, b = poly[lo], poly[min(lo+1, len(poly)-1)]
        span = dist[lo+1] - dist[lo] if lo+1 < len(dist) else 1.0
        t = 0.0 if span <= 0 else (s - dist[lo]) / span
        return (a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t)

    n = max(2, int(total / step) + 1)
    runs, cur = [], []
    prev_on = None
    for i in range(n+1):
        s = total * i / n
        on = ink_at(s)
        if on:
            if not cur:
                cur = [point_at(max(0.0, s - step))]
            cur.append(point_at(s))
        else:
            if len(cur) > 1:
                runs.append(cur)
            cur = []
    if len(cur) > 1:
        runs.append(cur)
    return runs or [poly]


class Raster:
    def __init__(self, svg, scale=3, bg=(11,16,32), width=None, height=None):
        svg = re.sub(r'\sxmlns="[^"]+"', '', svg)
        self.svg = svg
        self.scale = scale
        vb = re.search(r'viewBox="([^"]+)"', svg)
        w = f(re.search(r'\swidth="([^"]+)"', svg).group(1) if re.search(r'\swidth="([^"]+)"', svg) else 220)
        h = f(re.search(r'\sheight="([^"]+)"', svg).group(1) if re.search(r'\sheight="([^"]+)"', svg) else 180)
        self.ox = self.oy = 0.0
        if vb:
            p = [f(x) for x in NUM.findall(vb.group(1))]
            if len(p) == 4:
                w, h = p[2], p[3]
                self.ox, self.oy = p[0], p[1]
        self.w, self.h = int(round(w)), int(round(h))
        self.img = Image.new('RGB', (self.w*scale, self.h*scale), bg)
        self.d = ImageDraw.Draw(self.img, 'RGBA')
        self.m = [1,0,0,1,0,0]
        self.stack = []
        root = ET.fromstring(svg)
        self.walk(root)

    def P(self, p):
        x, y = apply(self.m, p)
        return ((x - self.ox)*self.scale, (y - self.oy)*self.scale)

    def walk(self, el):
        tag = el.tag.split('}')[-1]
        a = el.attrib
        if tag == 'g':
            self.stack.append(self.m)
            self.m = mul(self.m, parse_matrix(a.get('transform')))
        elif tag != 'svg':
            tr = a.get('transform')
            if tr:  # element-level transform (the bell rotates toward the hand)
                self.stack.append(self.m)
                self.m = mul(self.m, parse_matrix(tr))
                getattr(self, 'draw_' + tag.replace('-', '_'), self.skip)(el)
                self.m = self.stack.pop()
            else:
                getattr(self, 'draw_' + tag.replace('-', '_'), self.skip)(el)
        for c in el:
            self.walk(c)
        if tag == 'g':
            self.m = self.stack.pop()

    def skip(self, el): pass

    def style(self, el):
        fill = color(el.get('fill'), None)
        stroke = color(el.get('stroke'), None)
        op = opacity(el, 'opacity') * opacity(el, 'fill-opacity')
        sop = opacity(el, 'opacity') * opacity(el, 'stroke-opacity')
        sw = f(el.get('stroke-width'), 1.0) * self.scale
        return fill, stroke, op, sop, sw

    def draw_line(self, el):
        fill, stroke, op, sop, sw = self.style(el)
        if not stroke: return
        p1 = self.P((f(el.get('x1')), f(el.get('y1')))); p2 = self.P((f(el.get('x2')), f(el.get('y2'))))
        c = color(stroke) + (int(255*sop),)
        self.d.line([p1, p2], fill=c, width=max(1, int(round(sw))))
        r = sw/2
        for p in (p1, p2):
            if el.get('stroke-linecap') == 'round':
                self.d.ellipse([p[0]-r, p[1]-r, p[0]+r, p[1]+r], fill=c)

    def draw_circle(self, el):
        fill, stroke, op, sop, sw = self.style(el)
        cx, cy, r = f(el.get('cx')), f(el.get('cy')), f(el.get('r'))
        x, y = self.P((cx, cy)); R = r*self.scale
        if fill: self.d.ellipse([x-R, y-R, x+R, y+R], fill=color(fill)+(int(255*op),))
        if stroke:
            self.d.ellipse([x-R, y-R, x+R, y+R], outline=color(stroke)+(int(255*sop),), width=max(1,int(round(sw))))

    def draw_ellipse(self, el):
        fill, stroke, op, sop, sw = self.style(el)
        cx, cy, rx, ry = f(el.get('cx')), f(el.get('cy')), f(el.get('rx')), f(el.get('ry'))
        x, y = self.P((cx, cy)); RX, RY = rx*self.scale, ry*self.scale
        if fill: self.d.ellipse([x-RX, y-RY, x+RX, y+RY], fill=color(fill)+(int(255*op),))
        if stroke: self.d.ellipse([x-RX, y-RY, x+RX, y+RY], outline=color(stroke)+(int(255*sop),), width=max(1,int(round(sw))))

    def draw_rect(self, el):
        fill, stroke, op, sop, sw = self.style(el)
        x, y = f(el.get('x')), f(el.get('y')); w, h = f(el.get('width')), f(el.get('height'))
        rx = f(el.get('rx'), 0)
        p1, p2 = self.P((x, y)), self.P((x+w, y+h))
        box = [p1[0], p1[1], p2[0], p2[1]]
        if fill: self.d.rounded_rectangle(box, radius=rx*self.scale, fill=color(fill)+(int(255*op),))
        if stroke: self.d.rounded_rectangle(box, radius=rx*self.scale, outline=color(stroke)+(int(255*sop),), width=max(1,int(round(sw))))

    def draw_polygon(self, el):
        fill, stroke, op, sop, sw = self.style(el)
        pts = [self.P((float(x), float(y))) for x, y in re.findall(r'(-?\d*\.?\d+),(-?\d*\.?\d+)', el.get('points', ''))]
        if not pts: return
        if fill: self.d.polygon(pts, fill=color(fill)+(int(255*op),))
        if stroke: self.d.polygon(pts, outline=color(stroke)+(int(255*sop),))

    def draw_path(self, el):
        fill, stroke, op, sop, sw = self.style(el)
        dash = el.get('stroke-dasharray')
        dash = [x for x in re.split(r'[,\s]+', dash.strip())] if dash and dash != 'none' else None
        offset = f(el.get('stroke-dashoffset'), 0.0)
        for sub in parse_path(el.get('d', '')):
            for poly in flatten(sub):
                pts = [self.P(p) for p in poly]
                if fill and stroke is None:
                    self.d.polygon(pts, fill=color(fill)+(int(255*op),))
                elif stroke and not fill:
                    segs = dash_points(poly, dash, offset) if dash else [poly]
                    c = color(stroke)+(int(255*sop),)
                    W = max(1, int(round(sw)))
                    for sgm in segs:
                        sp = [self.P(p) for p in sgm]
                        self.d.line(sp, fill=c, width=W)
                        if el.get('stroke-linecap') == 'round' and len(sp) > 1:
                            r = sw/2
                            for p in (sp[0], sp[-1]):
                                self.d.ellipse([p[0]-r, p[1]-r, p[0]+r, p[1]+r], fill=c)
                elif fill and stroke:
                    self.d.polygon(pts, fill=color(fill)+(int(255*op),))
                    self.d.line(pts, fill=color(stroke)+(int(255*sop),), width=max(1,int(round(sw))))

    def save(self, path):
        self.img.save(path)
        return path
