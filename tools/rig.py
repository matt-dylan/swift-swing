"""Parametric figure rig for Swift Swing.

Replaces hand-typed joint coordinates with real kinematics:

  * anthropometric bone lengths derived from stature, so every limb is the same
    length in every keyframe -- no rubber arms, no rigidify() patch needed.
  * poses are authored as JOINT ANGLES / targets, not pixels.
  * 2-bone IK plants feet on the floor (or a box) and puts hands exactly on the
    bell handle, so nothing floats and nothing stretches.
  * each keyframe is built once in 3D author space and projected to BOTH views,
    so side and front can never disagree.

Author space: X = forward (way the figure faces), Y = up (0 = floor),
              Z = the figure's LEFT.

The renderer draws a shaped body (not a stick figure): the rig therefore also
emits, per view, the projected shoulder-line vector (`bw`), the projected
chest-depth vector (`bd`) and the projected facing vector (`fc`) so the
silhouette is correct in every camera.  `kn` is the bell's camera nearness
relative to the shoulders (used to sort the bell behind the body).
"""
import math

H = 126.0                 # stature in viewBox units
GROUND = 170.0            # floor line in the viewBox (matches app.js)
HEAD_R = 8.6
KB_R = 11.0

A_ANKLE = 0.039 * H       # floor -> ankle
A_SHANK = 0.246 * H       # ankle -> knee
A_THIGH = 0.245 * H       # knee -> hip
A_TRUNK = 0.288 * H       # hip -> shoulder
A_HEAD = 0.174 * H        # shoulder -> crown
A_UARM = 0.186 * H        # shoulder -> elbow
A_FARM = 0.146 * H        # elbow -> wrist
A_FOOT = 0.152 * H        # ankle -> toe
SHO_HW = 15.8             # shoulder half-width
HIP_HW = 9.6              # hip half-width
CH_D = 9.0                # chest half-depth (front-back)
GRIP = 16.5               # wrist -> bell centre, bell hanging from the hand

D2R = math.pi / 180.0


# --------------------------------------------------------------- vectors ----
def vadd(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def vsub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def vmul(a, s): return (a[0] * s, a[1] * s, a[2] * s)
def vdot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def vlen(a): return math.sqrt(vdot(a, a))


def vnorm(a):
    l = vlen(a)
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-9 else (0.0, 0.0, 0.0)


def dirv(theta, phi):
    """Unit direction away from a joint.

    theta = angle away from straight DOWN (0 = hanging, 90 = horizontal,
            180 = straight up);  phi = azimuth, 0 = forward, +90 = figure's
            left, 180 = backward.
    """
    t, p = theta * D2R, phi * D2R
    return (math.sin(t) * math.cos(p), -math.cos(t), math.sin(t) * math.sin(p))


def upv(lean, lat=0.0):
    """Upward direction tilted `lean` deg forward, `lat` deg toward the left."""
    t, p = lean * D2R, lat * D2R
    return (math.sin(t) * math.cos(p), math.cos(t), math.sin(t) * math.sin(p))


def rot_about(v, k, deg):
    """Rodrigues: rotate vector v about unit axis k by `deg` degrees."""
    if not deg:
        return v
    t = deg * D2R
    c, s = math.cos(t), math.sin(t)
    kxv = cross(k, v)
    kdv = vdot(k, v)
    return (v[0] * c + kxv[0] * s + k[0] * kdv * (1 - c),
            v[1] * c + kxv[1] * s + k[1] * kdv * (1 - c),
            v[2] * c + kxv[2] * s + k[2] * kdv * (1 - c))


# ------------------------------------------------------------------ IK ----
def ik2(root, target, l1, l2, pole):
    """Two-bone IK -> (middle joint, end joint).

    Bone lengths are never broken: an unreachable target is clamped to a straight
    limb aimed at the target. `pole` is the direction the middle joint bulges
    toward (knees forward, elbows back/down).
    """
    d = vsub(target, root)
    dist = vlen(d)
    u = vnorm(d) if dist > 1e-9 else (1.0, 0.0, 0.0)
    dmax, dmin = (l1 + l2) * 0.9995, abs(l1 - l2) + 1e-3
    dd = min(max(dist, dmin), dmax)
    w = vsub(pole, vmul(u, vdot(pole, u)))
    if vlen(w) < 1e-6:
        alt = (0.0, 0.0, 1.0) if abs(u[0]) < 0.9 else (1.0, 0.0, 0.0)
        w = vsub(alt, vmul(u, vdot(alt, u)))
    w = vnorm(w)
    a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd)
    h = math.sqrt(max(0.0, l1 * l1 - a * a))
    mid = vadd(vadd(root, vmul(u, a)), vmul(w, h))
    if dist > dmax:
        end = vadd(root, vmul(u, l1 + l2))
    elif dist < dmin:
        end = vadd(root, vmul(u, max(1e-3, l1 - l2)))
    else:
        end = target
    return mid, end


def chain(root, d1, l1, d2, l2):
    """Forward kinematics for a two-segment limb given both directions."""
    a = vadd(root, vmul(d1, l1))
    return a, vadd(a, vmul(d2, l2))


# ------------------------------------------------------------ projection ----
DEPTH_SIDE = 0.20      # oblique shear so near/far limbs separate in the side view
YAW_FRONT = 30.0       # default 3/4 yaw of the second camera (deg)


def proj_side(p, anchor=104.0):
    # camera on the figure's LEFT (+z): near limbs are the +z (F) ones, which the
    # renderer draws solid.  Forward (+x) stays to the right.
    return (anchor + p[0] + DEPTH_SIDE * p[2], GROUND - p[1])


def near_side(p):
    return p[2]


def proj_front(p, anchor=110.0, yaw=YAW_FRONT):
    # 3/4 view: the camera sits in FRONT of the figure and swings `yaw` degrees
    # toward its left (+z), so depth reads and floor poses are not squashed flat.
    a = yaw * D2R
    return (anchor + math.sin(a) * p[0] - math.cos(a) * p[2], GROUND - p[1])


def near_front(p, yaw=YAW_FRONT):
    a = yaw * D2R
    return math.cos(a) * p[0] + math.sin(a) * p[2]


def proj_vec(v, view, yaw=YAW_FRONT):
    """Project a free 3D vector (direction only, no origin offset)."""
    if view == 'side':
        return (v[0] + DEPTH_SIDE * v[2], -v[1])
    a = yaw * D2R
    return (math.sin(a) * v[0] - math.cos(a) * v[2], -v[1])


# ---------------------------------------------------------------- pose ----
def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _v3(p, z=0.0):
    """Author points may be 2D (sagittal plane) or full 3D."""
    p = tuple(p)
    return p if len(p) == 3 else (p[0], p[1], z)


def frames_of(spec):
    """Solve one keyframe.  Returns the 3D joints for both views.

    spec keys
      pelvis (x,y)     hip centre; x forward, y = height above the floor
      lean, lat        torso tilt (deg): forward and sideways
      roll             deg, roll the torso about its own axis (side plank)
      twist            deg, rotate the shoulder girdle vs the pelvis (russian twist)
      feet   {'F':(x,y,z), 'B':...}   ankle targets (default: planted under hips)
      toes   {'F':(x,y,z), 'B':...}   toe targets (default: flat on the floor)
      bell   (x,y,z) bell centre, or None
      grips  {'F':(dx,dy,dz), 'B':...}  wrist offset from the bell centre
      free   {'F': wrist target | ('hang',phi) | ('dir',d1,d2), 'B': ...}
      poles  {'F':(x,y,z), 'B':...}   elbow-bulge direction (default back/down)
      legpoles {'F':(x,y,z), 'B':...} knee-bulge direction (default chest-forward
                                       + a slight outward bias)
      head   deg        extra head tilt along the torso
      look   deg        turn the head about the torso axis (face direction)
    """
    pelvis = _v3(spec['pelvis'])
    px, py = pelvis[0], pelvis[1]
    lean = spec.get('lean', 0.0)
    lat = spec.get('lat', 0.0)
    u = upv(lean, lat)                                   # torso up
    L = vnorm(vsub((0, 0, 1), vmul(u, vdot(u, (0, 0, 1)))))   # shoulder/hip line
    F = vnorm(cross(u, L))                               # chest-facing direction
    # roll about the torso axis (does not change u), then twist the shoulders
    Lr = rot_about(L, u, spec.get('roll', 0.0))
    Fr = cross(u, Lr)
    Ls = rot_about(Lr, u, spec.get('twist', 0.0))
    Fs = cross(u, Ls)
    Fh = rot_about(Fs, u, spec.get('look', 0.0))        # face direction
    Lh = rot_about(Ls, u, spec.get('look', 0.0))

    sho_c = vadd(pelvis, vmul(u, A_TRUNK))
    hip_L, hip_R = vadd(pelvis, vmul(Lr, HIP_HW)), vsub(pelvis, vmul(Lr, HIP_HW))
    sho_L, sho_R = vadd(sho_c, vmul(Ls, SHO_HW)), vsub(sho_c, vmul(Ls, SHO_HW))
    head = vadd(sho_c, vmul(u, A_HEAD - HEAD_R + spec.get('head', 0.0)))
    if spec.get('headshift'):
        head = vadd(head, vmul(Fs, spec['headshift']))   # chin tuck / head back

    # ---- optional: place the bell from a straight-arm angle ----------------
    # Authoring "arms hang 16 deg behind vertical" is how a lift is actually
    # taught, and it guarantees the hand can reach the handle -- the bell can
    # never be parked somewhere the arm cannot get to.
    bell = _v3(spec['bell']) if spec.get('bell') is not None else None
    armang = spec.get('armang') or {}
    woff = _v3(spec['woff']) if spec.get('woff') is not None else (0.0, -GRIP, 0.0)
    if armang:                                   # author the bell from the arm
        two = 'F' in armang and 'B' in armang
        s0 = 'F' if 'F' in armang else 'B'
        th, ph = armang[s0]
        # two-hand hold: the bell sits on the midline, so swing it off the
        # shoulder centre; one-hand hold: off the working shoulder.
        sho0 = sho_c if two else (sho_L if s0 == 'F' else sho_R)
        reach = (A_UARM + A_FARM) * 0.97
        bell = vadd(vadd(sho0, vmul(dirv(th, ph), reach)), woff)

    J = {'head': head, 'sho': sho_c, 'pelvis': pelvis, 'L': Lr, 'F': Fr,
         'Ls': Ls, 'Fs': Fs, 'Fh': Fh, 'Lh': Lh, 'u': u}

    # ---- legs: ankle planted, knee solved forward -------------------------
    feet = spec.get('feet') or {}
    toes = spec.get('toes') or {}
    legs = {}
    legpoles = spec.get('legpoles') or {}
    for side, hipj, sgn in (('F', hip_L, 1.0), ('B', hip_R, -1.0)):
        ank = feet.get(side)
        if ank is None:
            ank = (px + 2.0, A_ANKLE, sgn * 7.0)
        ank = _v3(ank)
        lp = legpoles.get(side)
        kpole = (_v3(lp) if lp is not None
                 else vnorm(vadd(vmul(Fr, 1.0), vmul(Lr, 0.10 * sgn))))
        knee, ank_end = ik2(hipj, ank, A_THIGH, A_SHANK, kpole)
        if vlen(vsub(ank_end, ank)) > 1e-6:
            ank = ank_end          # unreachable: straighten toward it, never break bone
        toe = _v3(toes[side]) if side in toes else None
        if toe is None:
            drop = ank[1] / A_FOOT                        # level the foot on floor
            drop = min(0.95, max(0.0, drop))
            fd = vnorm(vadd(vmul(Fr, math.sqrt(1 - drop * drop)), (0, -drop, 0)))
            toe = vadd(ank, vmul(fd, A_FOOT))
        legs[side] = (hipj, knee, ank, tuple(toe))
    J['legs'] = legs

    # ---- arms -------------------------------------------------------------
    grips = spec.get('grips') or {}
    free = spec.get('free') or {}
    poles = spec.get('poles') or {}
    arms = {}
    for side, sho in (('F', sho_L), ('B', sho_R)):
        sgn = 1.0 if side == 'F' else -1.0
        if bell is not None and side in grips:
            g = _v3(grips[side])
            target = vadd(bell, g)
            pole = _v3(poles[side]) if side in poles else vnorm(vadd(vmul(Fs, -0.75), (0, -0.55, 0)))
            mid, end = ik2(sho, target, A_UARM, A_FARM, pole)
        elif side in free:
            f = free[side]
            if f == 'hang' or (isinstance(f, tuple) and f and f[0] == 'hang'):
                phi = (f[1] if isinstance(f, tuple) and len(f) > 1 else 0.0) * sgn
                # full arm length, hanging straight down (the old vnorm() left
                # the wrist 1 unit from the shoulder: the elbow folded back up)
                target = vadd(sho, vmul(dirv(8, phi), (A_UARM + A_FARM) * 0.99))
                pole = poles.get(side) or (-1.0, 0, 0)
                mid, end = ik2(sho, target, A_UARM, A_FARM, pole)
            elif isinstance(f, tuple) and f and f[0] == 'dir':
                mid, end = chain(sho, dirv(*f[1]), A_UARM, dirv(*f[2]), A_FARM)
            else:
                target = _v3(f)
                pole = _v3(poles[side]) if side in poles else vnorm(vadd(vmul(Fs, -0.75), (0, -0.55, 0)))
                mid, end = ik2(sho, target, A_UARM, A_FARM, pole)
        else:                                            # default: hang
            target = vadd(sho, (0, -(A_UARM + A_FARM) * 0.99, 0))
            mid, end = ik2(sho, target, A_UARM, A_FARM, (-1.0, 0, 0))
        arms[side] = (sho, mid, end)
    J['arms'] = arms
    J['bell'] = bell
    J['sho_L'], J['sho_R'] = sho_L, sho_R
    # Bell orientation: 3D offset from the bell centre to the gripping hand(s),
    # averaged.  The renderer turns the bell so its handle points at this hand
    # (projected per view); authoring it in 3D keeps the rotation steady through
    # the press instead of snapping when the 2D offset passes through zero.
    if bell is not None:
        gs = [arms[side][-1] for side in ('F', 'B') if side in grips]
        if gs:
            J['grip3d'] = tuple(sum(g[i] for g in gs) / len(gs) - bell[i]
                                for i in range(3))
    return J


def _flat(pts, proj):
    out = []
    for p in pts:
        x, y = proj(p)
        out += [round(x, 1), round(y, 1)]
    return out


def _vec2(v, view, yaw):
    x, y = proj_vec(v, view, yaw)
    return [round(x, 1), round(y, 1)]


def emit(J, anchor_side=104.0, anchor_front=110.0, yaw=YAW_FRONT):
    """Project a solved keyframe into both views, in app.js frame format."""
    def one(view):
        if view == 'side':
            proj = lambda p: proj_side(p, anchor_side)
            near = near_side
        else:
            proj = lambda p: proj_front(p, anchor_front, yaw)
            near = lambda p: near_front(p, yaw)
        f = {
            'head': [round(v, 1) for v in proj(J['head'])],
            'spine': [[round(v, 1) for v in proj(J['sho'])],
                      [round(v, 1) for v in proj(J['pelvis'])]],
            'armsF': _flat(J['arms']['F'], proj),
            'armsB': _flat(J['arms']['B'], proj),
            'legsF': _flat(J['legs']['F'], proj),
            'legsB': _flat(J['legs']['B'], proj),
            # body-shape vectors for the renderer (see module docstring)
            'bw': _vec2(vmul(J['Ls'], SHO_HW), view, yaw),
            'bd': _vec2(vmul(J['Fs'], CH_D), view, yaw),
            'fc': _vec2(J['Fh'], view, yaw),
        }
        if J['bell'] is not None:
            f['kb'] = [round(v, 1) for v in proj(J['bell'])]
            f['kn'] = round(near(J['bell']) - near(J['sho']), 1)
            g = J.get('grip3d')
            if g is not None:
                sx, sy = proj_vec(g, view, yaw)
                if math.hypot(sx, sy) > 1e-3:
                    ang = math.degrees(math.atan2(sy, sx)) + 90.0
                    while ang > 180.0:
                        ang -= 360.0
                    while ang <= -180.0:
                        ang += 360.0
                    f['ka'] = round(ang, 1)
        return f
    return {'side': one('side'), 'front': one('front')}


def build(spec, **kw):
    """Solve + project.  Returns (side_frame, front_frame)."""
    a = emit(frames_of(spec), **kw)
    return a['side'], a['front']
