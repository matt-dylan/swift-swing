"""Exercise keyframes, authored in 3D anatomical space.

Author axes (see rig.py):  +x forward (figure faces +x) · +y up from the floor
· +z the figure's LEFT.  One spec per keyframe -> rig solves the joints (IK keeps
bones rigid, feet planted) -> emitted into BOTH the side and the 3/4 front view,
so the two angles can never disagree.

Grip offsets are wrist-minus-bell, in author units.  The bell's handle loop sits
~16.5 above the ball centre, so a hand wrapped on the handle has its wrist at
`GRIP` above the ball centre -- or, when the bell is locked out overhead, the
same distance BELOW it (see hold()).

Every builder returns one rep, keyframe by keyframe:
  * a one-way list (swing hike -> top, deadlift floor -> stand) is played out and
    back by the app's ping-pong, so the list holds exactly one rep;
  * lifts that are symmetrical (squats, curls, presses) list the working half
    and ping-pong returns along it;
  * true loops (halo, russian twist, plank pass, alternating swing) list the
    whole loop.
`TEMPO` is the wall-clock length of one rep in ms (the app derives `seg`).
"""
import math
from rig import (A_ANKLE, A_FOOT, A_THIGH, A_SHANK, A_UARM, A_FARM, A_TRUNK,
                 A_HEAD, HEAD_R, GRIP, H, dirv, upv, vnorm, rot_about, cross)

HIP = A_ANKLE + A_SHANK + A_THIGH          # 66.8: hip height with straight legs
STAND_Y = HIP - 0.4
REACH = (A_UARM + A_FARM) * 0.97

GRIPV = (0.0, GRIP, 0.0)
KB_BACK = {'halo'}                 # bell orbits BEHIND the body -> draw it behind
SINGLE_VIEW = {'side-plank'}      # one view only (the 3/4 front view adds nothing)


def v3(p, z=0.0):
    """Promote a 2-tuple author point to 3D (z defaults to the sagittal plane)."""
    if len(p) == 3:
        return tuple(p)
    return (p[0], p[1], z)


def toe_at(ankle, yaw=0.0, flat=True):
    """Toe target for a foot planted on the floor, turned `yaw` deg outward."""
    if not flat:
        return None
    a = math.radians(yaw)
    run = math.sqrt(max(1.0, A_FOOT * A_FOOT - ankle[1] * ankle[1]))
    return (ankle[0] + run * math.cos(a), 0.0, ankle[2] + run * math.sin(a))


def stance(yaw=0.0, width=9.5, fore=2.0):
    """Both feet planted, toes turned `yaw` deg out, `width` half-width apart."""
    out = {}
    for side, sgn in (('F', 1.0), ('B', -1.0)):
        ank = (fore, A_ANKLE, sgn * width)
        out[side] = (ank, toe_at(ank, sgn * yaw))
    return out


def flat(x, width, yaw=8.0):
    """Both feet planted flat at fore-aft `x` (toes turned out by `yaw`)."""
    out = {}
    for side, sgn in (('F', 1.0), ('B', -1.0)):
        ank = (x, A_ANKLE, sgn * width)
        out[side] = (ank, toe_at(ank, sgn * yaw))
    return out


def toe_up(ank, fwd=0.28):
    """Toe target for an airborne foot whose toes point at the ceiling."""
    dy = math.sqrt(max(0.0, 1.0 - fwd * fwd))
    return (ank[0] + A_FOOT * fwd, ank[1] + A_FOOT * dy, ank[2])


def toe_point(ank, d):
    """Toe target for an airborne foot pointing along vector d."""
    ln = math.sqrt(sum(c * c for c in d)) or 1.0
    return tuple(ank[i] + A_FOOT * d[i] / ln for i in range(3))


def sho_of(px, py, lean, lat=0.0):
    """Shoulder-centre position for a pelvis at (px, py) leaning by `lean`."""
    u = upv(lean, lat)
    return (px + u[0] * A_TRUNK, py + u[1] * A_TRUNK, u[2] * A_TRUNK)


def hold(deg, out=0.0, two=False, wh=6.5):
    """Straight-arm hold `deg` away from straight down (+ forward, - behind).

    The bell is placed from the shoulder at full arm reach, so the arm can never
    be asked to reach further than it can.  `out` = how much the bell has swung
    out along the arm line: 0 = hanging straight under the wrist (a dead hang),
    1 = continuing the arm line (the float at the top of a swing, a lockout).
    Returns (armang, woff, grips) ready for spec().
    """
    ph = 0.0 if deg >= 0 else 180.0
    th = abs(deg) % 360.0
    d = dirv(th, ph)
    w = (d[0] * out, d[1] * out - (1.0 - out), d[2] * out)
    ln = math.sqrt(sum(c * c for c in w)) or 1.0
    woff = tuple(c / ln * GRIP for c in w)
    g = (-woff[0], -woff[1])
    if two:
        return ({'F': (th, ph), 'B': (th, ph)}, woff,
                {'F': (g[0], g[1], wh), 'B': (g[0], g[1], -wh)})
    return {'F': (th, ph)}, woff, {'F': (g[0], g[1], 0.0)}


def free_swing(deg, bend=18.0):
    """A free arm swinging in the sagittal plane (counterbalance)."""
    ph = 0.0 if deg >= 0 else 180.0
    th = abs(deg)
    return ('dir', (th, ph), (max(0.0, th - bend), ph))


def spec(pelvis, lean=0.0, lat=0.0, roll=0.0, twist=0.0, feet=None, bell=None,
         grips=None, free=None, poles=None, head=0.0, toes=None, armang=None,
         woff=None, look=0.0, headshift=None):
    """Assemble one rig spec (all optional parts only when given)."""
    f, t = {}, {}
    if feet:
        for side, v in feet.items():
            if isinstance(v, tuple) and len(v) == 2 and isinstance(v[1], tuple):
                f[side], t[side] = v3(v[0]), v3(v[1])
            else:
                f[side] = v3(v)
    s = {'pelvis': v3(pelvis), 'lean': lean, 'lat': lat}
    if roll:
        s['roll'] = roll
    if twist:
        s['twist'] = twist
    if look:
        s['look'] = look
    if f:
        s['feet'] = f
    if t:
        s['toes'] = t
    if bell is not None:
        s['bell'] = v3(bell)
    if armang:
        s['armang'] = armang
    if woff is not None:
        s['woff'] = woff
    if grips:
        s['grips'] = {k: v3(v) for k, v in grips.items()}
    if free:
        s['free'] = {k: (v if isinstance(v, str) else
                         (('hang', v[1]) if isinstance(v, tuple) and v and v[0] == 'hang'
                          else (('dir', v[1], v[2]) if isinstance(v, tuple) and v and v[0] == 'dir'
                                else v3(v))))
                     for k, v in free.items()}
    if poles:
        s['poles'] = {k: v3(v) for k, v in poles.items()}
    if head:
        s['head'] = head
    if headshift:
        s['headshift'] = headshift
    return s


# ================================================================ SWING FAMILY
def swing():
    """Two-hand swing: hike the bell back between the legs, snap the hips and
    float it to chest height on straight arms.  Hips hinge, knees only soften."""
    out = []
    K = [  # pelvis_x, pelvis_y, lean, arm deg from straight-down (+ fwd), swing-out
        (-16.0, 57.0, 62, -25, 0.00),
        (-13.0, 58.6, 55, -14, 0.10),
        (-8.5, 60.6, 42, -2, 0.30),
        (-3.5, 63.0, 26, 15, 0.55),
        (0.0, 65.0, 12, 30, 0.80),
        (0.5, 66.2, 4, 44, 0.95),
        (1.0, 66.6, 0, 54, 1.00),
        (1.0, 66.7, -2, 60, 1.00),
    ]
    for px, py, lean, deg, o in K:
        ang, woff, grips = hold(deg, o, two=True)
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9.5, fore=2),
                        armang=ang, woff=woff, grips=grips,
                        poles={'F': (-0.5, -0.8, 0.0), 'B': (-0.5, -0.8, 0.0)}))
    return out


def sa_swing():
    """Single-arm swing: same hinge and bell arc, one hand on the bell, the other
    arm swings back as a counterbalance.  Working arm = F."""
    out = []
    K = [  # pelvis_x, pelvis_y, lean, working arm deg, out, free arm deg
        (-16.0, 57.0, 62, -24, 0.00, -34),
        (-13.0, 58.6, 55, -13, 0.10, -24),
        (-8.5, 60.6, 42, 0, 0.30, -8),
        (-3.5, 63.0, 26, 16, 0.55, 8),
        (0.0, 65.0, 12, 32, 0.80, 18),
        (0.5, 66.2, 4, 46, 0.95, 22),
        (1.0, 66.6, 0, 56, 1.00, 20),
        (1.0, 66.7, -2, 62, 1.00, 16),
    ]
    for px, py, lean, deg, o, fdeg in K:
        ang, woff, grips = hold(deg, o)
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9.5, fore=2),
                        armang=ang, woff=woff, grips=grips,
                        free={'B': free_swing(fdeg)},
                        poles={'F': (-0.5, -0.8, 0.0), 'B': (-0.9, -0.3, 0.0)}))
    return out


def alt_sa_swing():
    """Alternating single-arm swing (hand-to-hand): the bell floats up in one
    hand, swings back down and is passed across at the hike.  The loop visits F
    then B, so ping-pong plays the pair back and forth.  Bilateral by design."""
    half = [  # pelvis_x, pelvis_y, lean, arm deg, out, free deg
        (1.0, 66.6, 0, 54, 1.00, 18),
        (0.0, 65.0, 12, 30, 0.80, 12),
        (-8.5, 60.6, 42, -2, 0.30, -10),
        (-16.0, 57.0, 62, -24, 0.00, -30),
    ]
    K = [(p, 'F', 3.0) for p in half] + [(p, 'B', -3.0) for p in reversed(half)]
    out = []
    for (px, py, lean, deg, o, fdeg), hand, z in K:
        ang, woff, grips = hold(deg, o)
        other = 'B' if hand == 'F' else 'F'
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9.5, fore=2),
                        armang={hand: ang['F']}, woff=(woff[0], woff[1], z),
                        grips={hand: grips['F']},
                        free={other: free_swing(fdeg, 16.0)},
                        poles={hand: (-0.5, -0.8, 0.0), other: (-0.9, -0.3, 0.0)}))
    return out


def snatch():
    """One-arm snatch: hike back, drive with the hips and guide the bell up close
    to the body, then punch through to a vertical lockout over the shoulder.
    Working arm = F; the free arm counterbalances."""
    out = []
    K = [  # pelvis_x, pelvis_y, lean, arm deg, out, free deg
        (-15.0, 57.0, 62, -28, 0.00, -30),
        (-11.0, 58.8, 54, -10, 0.10, -18),
        (-6.0, 61.0, 40, 8, 0.35, -2),
        (-1.0, 63.5, 22, 34, 0.62, 12),
        (0.5, 65.4, 8, 68, 0.86, 16),
        (0.5, 66.4, 2, 112, 0.97, 12),
        (0.5, 66.7, 0, 146, 1.00, 6),
        (0.5, 66.8, 0, 170, 1.00, 2),
        (1.0, 66.8, -1, 176, 1.00, 0),
    ]
    for px, py, lean, deg, o, fdeg in K:
        ang, woff, grips = hold(deg, o)
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9.5, fore=2),
                        armang=ang, woff=woff, grips=grips,
                        free={'B': free_swing(fdeg, 16.0)},
                        poles={'F': (-0.3, -0.9, -0.2), 'B': (-0.9, -0.3, 0.0)},
                        head=(-4 if deg > 100 else 0)))
    return out


def deadlift():
    """Two-hand kettlebell deadlift: hinge to the bell on the floor (hips high,
    chest proud, shins nearly upright) then stand tall with the bell at the
    thighs.  The arms stay long the whole way."""
    out = []
    K = [  # pelvis_x, pelvis_y, lean, arm deg
        (-15.0, 50.0, 60, 0),
        (-12.5, 52.5, 54, 0),
        (-9.0, 56.0, 44, 0),
        (-5.0, 59.5, 31, 0),
        (-1.5, 63.0, 17, 0),
        (0.5, 65.6, 6, 0),
        (1.0, 66.5, 0, 0),
    ]
    for px, py, lean, deg in K:
        ang, woff, grips = hold(deg, 0.0, two=True)
        out.append(spec((px, py), lean=lean, feet=stance(yaw=10, width=9.5, fore=2),
                        armang=ang, woff=woff, grips=grips,
                        poles={'F': (-0.5, -0.8, 0.0), 'B': (-0.5, -0.8, 0.0)},
                        head=(-6 if lean > 40 else 0)))
    return out


def suitcase_deadlift():
    """Suitcase deadlift: the deadlift hinge with the bell in ONE hand at the
    side, the free arm out for balance and the torso square. Working arm = F."""
    out = []
    K = [  # pelvis_x, pelvis_y, lean, arm deg, free deg
        (-15.0, 50.0, 60, 0, -22),
        (-12.5, 52.5, 54, 0, -18),
        (-9.0, 56.0, 44, 0, -14),
        (-5.0, 59.5, 31, 0, -10),
        (-1.5, 63.0, 17, 0, -8),
        (0.5, 65.6, 6, 0, -6),
        (1.0, 66.5, 0, 0, -6),
    ]
    for px, py, lean, deg, fdeg in K:
        ang, woff, grips = hold(deg, 0.0)
        out.append(spec((px, py), lean=lean, feet=stance(yaw=10, width=10, fore=2),
                        armang=ang, woff=woff, grips=grips,
                        free={'B': free_swing(fdeg, 10.0)},
                        poles={'F': (-0.5, -0.8, 0.0), 'B': (-0.8, -0.4, 0.2)},
                        head=(-6 if lean > 40 else 0)))
    return out


def sumo_row():
    """Sumo deadlift high row: wide stance, hinge to the bell between the feet,
    then drive through the legs and pull the bell to the chest with high elbows."""
    out = []
    K = [  # pelvis_x, pelvis_y, lean, arm deg, out
        (-18.0, 46.0, 58, 0, 0.0),
        (-14.0, 50.0, 50, 0, 0.0),
        (-10.0, 54.0, 40, 0, 0.0),
        (-5.0, 58.5, 26, 8, 0.15),
        (-1.0, 62.5, 12, 22, 0.30),
    ]
    for px, py, lean, deg, o in K:
        ang, woff, grips = hold(deg, o, two=True, wh=7.0)
        out.append(spec((px, py), lean=lean, feet=stance(yaw=40, width=20, fore=1),
                        armang=ang, woff=woff, grips=grips,
                        poles={'F': (-0.4, -0.85, 0.1), 'B': (-0.4, -0.85, -0.1)},
                        head=(-6 if lean > 40 else 0)))
    # top of the high row: bell racked at the chest, elbows driven high and wide
    sho = sho_of(0.0, 64.5, 6)
    out.append(spec((0.0, 64.5), lean=6, feet=stance(yaw=40, width=20, fore=1),
                    bell=(sho[0] + 15.0, sho[1] - 12.0, 0.0),
                    grips={'F': (0.0, 12.0, 8.0), 'B': (0.0, 12.0, -8.0)},
                    poles={'F': (0.1, 0.9, 0.55), 'B': (0.1, 0.9, -0.55)}))
    return out


def clean_press():
    """Clean & press: hinge, clean the bell to the rack at the chest, press it
    overhead to a vertical lockout, then lower back to the floor. Working arm = F."""
    out = []
    K1 = [  # pelvis_x, pelvis_y, lean, arm deg, out, free deg
        (-15.0, 50.0, 60, 0, 0.00, -10),
        (-14.0, 54.0, 52, -22, 0.05, -24),   # hike back, bell swings behind
        (-6.0, 59.0, 34, 6, 0.45, -6),       # drive: bell rises in front
        (0.0, 62.5, 14, 44, 0.75, 8),
    ]
    for px, py, lean, deg, o, fdeg in K1:
        ang, woff, grips = hold(deg, o)
        out.append(spec((px, py), lean=lean, feet=stance(yaw=10, width=9.5, fore=2),
                        armang=ang, woff=woff, grips=grips,
                        free={'B': free_swing(fdeg, 12.0)},
                        poles={'F': (-0.6, -0.7, -0.1), 'B': (-0.9, -0.3, 0.0)}))
    # rack: bell on the forearm at the chest, elbow tucked down, knees soft
    sho = sho_of(0.0, 63.5, 4)
    out.append(spec((0.0, 63.5), lean=4, feet=stance(yaw=10, width=9.5, fore=2),
                    bell=(sho[0] + 16.0, sho[1] - 14.0, 14.0),
                    grips={'F': (0.0, 12.0, 0.0)}, free={'B': ('hang', 0)},
                    poles={'F': (-0.35, -0.93, 0.0)}))
    # press: elbow under the bell, bell drives straight up
    sho = sho_of(0.0, 66.2, 0)
    out.append(spec((0.0, 66.2), lean=0, feet=stance(yaw=10, width=9.5, fore=2),
                    bell=(sho[0] + 15.0, sho[1] + 16.0, 15.0),
                    grips={'F': (0.0, -2.0, 0.0)}, free={'B': ('hang', 0)},
                    poles={'F': (0.45, -0.85, 0.05)}))
    ang, woff, grips = hold(172, 1.0)
    out.append(spec((0.0, 66.6), lean=-1, feet=stance(yaw=10, width=9.0, fore=2),
                    armang=ang, woff=woff, grips=grips, free={'B': ('hang', 0)},
                    poles={'F': (-0.3, 0.9, -0.2)}))
    return out


def thruster():
    """Squat to press: bell racked at the chest, full squat, then drive up and
    press the bell overhead in one continuous motion."""
    out = []
    def rack_bell(px, py, lean):
        sho = sho_of(px, py, lean)
        return (sho[0] + 16.0, sho[1] - 16.0, 0.0)

    K = [  # pelvis_y, lean
        (66.4, 5), (56.0, 12), (38.0, 22), (40.0, 20), (56.0, 12), (65.0, 4),
    ]
    for py, lean in K:
        out.append(spec((0.0, py), lean=lean, feet=stance(yaw=20, width=14, fore=2),
                        bell=rack_bell(0.0, py, lean),
                        grips={'F': (0.0, 12.0, 8.5), 'B': (0.0, 12.0, -8.5)},
                        poles={'F': (-0.3, -0.9, -0.3), 'B': (-0.3, -0.9, 0.3)}))
    sho = sho_of(0.0, 65.8, 1)
    out.append(spec((0.0, 65.8), lean=1, feet=stance(yaw=20, width=14, fore=2),
                    bell=(sho[0] + 14.0, sho[1] + 14.0, 0.0),
                    grips={'F': (0.0, -8.0, 7.5), 'B': (0.0, -8.0, -7.5)},
                    poles={'F': (0.45, -0.85, -0.25), 'B': (0.45, -0.85, 0.25)}))
    ang, woff, grips = hold(175, 1.0, two=True, wh=7.5)
    out.append(spec((0.0, 66.6), lean=-2, feet=stance(yaw=20, width=13, fore=2),
                    armang=ang, woff=woff, grips=grips,
                    poles={'F': (-0.2, 0.9, -0.3), 'B': (-0.2, 0.9, 0.3)}))
    for py, lean in [(63.0, 8), (56.0, 12), (44.0, 18), (38.0, 22)]:
        out.append(spec((0.0, py), lean=lean, feet=stance(yaw=20, width=14, fore=2),
                        bell=rack_bell(0.0, py, lean),
                        grips={'F': (0.0, 12.0, 8.5), 'B': (0.0, 12.0, -8.5)},
                        poles={'F': (-0.3, -0.9, -0.3), 'B': (-0.3, -0.9, 0.3)}))
    return out


# ===================================================================== SQUATS
def goblet_squat():
    """Goblet squat: bell held at the chest, elbows inside the knees, hips sink
    below parallel, torso tall."""
    out = []
    for py, lean in [(66.4, 4), (56.0, 10), (46.0, 16), (37.0, 22), (32.0, 26),
                     (37.0, 22), (46.0, 16), (56.0, 10)]:
        sho = sho_of(0.0, py, lean)
        out.append(spec((0.0, py), lean=lean, feet=stance(yaw=22, width=14, fore=2),
                        bell=(sho[0] + 16.0, sho[1] - 17.0, 0.0),
                        grips={'F': (0.0, 12.0, 9.0), 'B': (0.0, 12.0, -9.0)},
                        poles={'F': (-0.35, -0.9, -0.25), 'B': (-0.35, -0.9, 0.25)}))
    return out


def sumo_squat():
    """Sumo squat: very wide stance, toes out, knees tracking over the toes;
    bell held at the chest."""
    out = []
    for py, lean in [(65.5, 4), (55.0, 10), (45.0, 16), (36.0, 22), (31.0, 26),
                     (36.0, 22), (45.0, 16), (55.0, 10)]:
        sho = sho_of(0.0, py, lean)
        out.append(spec((0.0, py), lean=lean, feet=stance(yaw=44, width=21, fore=2),
                        bell=(sho[0] + 16.0, sho[1] - 17.0, 0.0),
                        grips={'F': (0.0, 12.0, 9.0), 'B': (0.0, 12.0, -9.0)},
                        poles={'F': (-0.3, -0.9, -0.45), 'B': (-0.3, -0.9, 0.45)}))
    return out


def overhead_squat():
    """Overhead squat: bell locked out overhead for the whole squat, arms long,
    ribs stacked; hips sink below parallel without the bell drifting forward."""
    out = []
    ang, woff, grips = hold(176, 1.0, two=True, wh=8.0)
    for py, lean in [(66.4, 2), (56.0, 8), (46.0, 14), (37.0, 20), (32.0, 24),
                     (37.0, 20), (46.0, 14), (56.0, 8)]:
        out.append(spec((0.0, py), lean=lean, feet=stance(yaw=20, width=14, fore=2),
                        armang=ang, woff=woff, grips=grips,
                        poles={'F': (-0.25, 0.92, -0.3), 'B': (-0.25, 0.92, 0.3)}))
    return out


def split_squat():
    """Split squat: long staggered stance, bell at the chest; the back knee sinks
    toward the floor and the front heel drives the stand."""
    out = []
    F_ANK = (14.0, A_ANKLE, 9.0)
    B_ANK = (-26.0, A_ANKLE, -9.0)
    feet = {'F': (F_ANK, toe_at(F_ANK, 4)), 'B': (B_ANK, toe_at(B_ANK, -6))}
    for py, lean in [(60.0, 4), (52.0, 6), (44.0, 8), (37.0, 10), (35.0, 10),
                     (37.0, 10), (44.0, 8), (52.0, 6)]:
        sho = sho_of(0.0, py, lean)
        out.append(spec((0.0, py), lean=lean, feet=feet,
                        bell=(sho[0] + 16.0, sho[1] - 16.0, 0.0),
                        grips={'F': (0.0, 12.0, 9.0), 'B': (0.0, 12.0, -9.0)},
                        poles={'F': (-0.3, -0.9, -0.25), 'B': (-0.3, -0.9, 0.25)}))
    return out


def lateral_lunge():
    """Lateral lunge: step out to the side, sit the hips back over that leg while
    the other stays long, then push back to the start.  The step lives in z."""
    out = []

    def one(py, lean, lat, fz, bz, px, lift=0.0):
        sho = sho_of(px, py, lean, lat)
        fa = (px + 2.0, A_ANKLE + lift, fz)
        ba = (2.0, A_ANKLE, bz)
        ftoe = toe_at((fa[0], A_ANKLE, fa[2]), 20) if not lift else toe_point(fa, (0.85, -0.3, 0.35))
        return spec((px, py, 0.0), lean=lean, lat=lat,
                    feet={'F': (fa, ftoe), 'B': (ba, toe_at(ba, -8))},
                    bell=(sho[0] + 15.0, sho[1] - 16.0, sho[2]),
                    grips={'F': (0.0, 12.0, 9.0), 'B': (0.0, 12.0, -9.0)},
                    poles={'F': (-0.3, -0.9, -0.2), 'B': (-0.3, -0.9, 0.2)})

    out.append(one(66.0, 3, 0.0, 9.5, -9.5, 0.0))                    # standing
    out.append(one(63.0, 5, 4.0, 26.0, -11.0, 2.0, lift=4.0))        # stepping out
    out.append(one(50.0, 8, 8.0, 31.0, -22.0, 4.0))                  # sinking over it
    out.append(one(39.0, 10, 10.0, 32.0, -30.0, 5.0))                # bottom
    out.append(one(50.0, 8, 8.0, 31.0, -26.0, 4.0))                  # pushing back
    out.append(one(63.0, 5, 4.0, 22.0, -16.0, 2.0, lift=3.0))
    return out


# ============================================================== UPPER BODY
def curl():
    """Curl: elbow pinned to the ribs, the bell swings from the hang to the
    shoulder on a fixed elbow; the bell follows the forearm.  Working arm = F."""
    out = []
    for phi in (10, 44, 84, 124, 156, 172):
        sho = sho_of(0.0, 66.4, 0)
        E = (sho[0] + 1.0, sho[1] - A_UARM)
        d = (math.sin(math.radians(phi)), -math.cos(math.radians(phi)))
        wr = (E[0] + A_FARM * d[0], E[1] + A_FARM * d[1])
        k = min(1.0, max(0.0, (phi - 20.0) / 80.0))
        gx, gy = d[0] * k, d[1] * k - (1.0 - k)
        gl = math.hypot(gx, gy) or 1.0
        grip = (gx / gl * GRIP, gy / gl * GRIP, 0.0)
        bell = (wr[0] - grip[0], wr[1] - grip[1], 15.8)
        out.append(spec((0.0, 66.4), lean=0, feet=stance(yaw=8, width=9.5, fore=2),
                        bell=bell, grips={'F': grip}, free={'B': ('hang', 0)},
                        poles={'F': (0.0, -1.0, 0.0)}))
    return out


def press():
    """Single-arm press: from the rack at the shoulder the bell drives straight
    up to a vertical lockout over the ear. Working arm = F."""
    out = []
    sho = sho_of(0.0, 66.2, 0)
    out.append(spec((0.0, 66.2), lean=0, feet=stance(yaw=8, width=9.5, fore=2),
                    bell=(sho[0] + 15.0, sho[1] - 4.0, 15.8), grips={'F': (0.0, 6.0, 0.0)},
                    free={'B': ('hang', 0)}, poles={'F': (-0.3, -0.95, 0.0)}))
    out.append(spec((0.0, 66.4), lean=0, feet=stance(yaw=8, width=9.5, fore=2),
                    bell=(sho[0] + 19.0, sho[1] + 12.0, 15.8), grips={'F': (0.0, -6.0, 0.0)},
                    free={'B': ('hang', 0)}, poles={'F': (0.45, -0.85, 0.0)}))
    out.append(spec((0.0, 66.5), lean=0, feet=stance(yaw=8, width=9.5, fore=2),
                    bell=(sho[0] + 18.0, sho[1] + 30.0, 15.8), grips={'F': (0.0, -14.0, 0.0)},
                    free={'B': ('hang', 0)}, poles={'F': (0.3, -0.9, -0.15)}))
    ang, woff, grips = hold(172, 1.0)
    out.append(spec((0.0, 66.6), lean=-1, feet=stance(yaw=8, width=9.0, fore=2),
                    armang=ang, woff=woff, grips=grips, free={'B': ('hang', 0)},
                    poles={'F': (-0.3, 0.9, -0.2)}))
    return out


def push_press():
    """Single-arm push press: a quick knee dip, then the legs drive the bell
    overhead to the same lockout as the strict press. Working arm = F."""
    out = []
    sho = sho_of(0.0, 66.0, 0)
    out.append(spec((0.0, 66.0), lean=0, feet=stance(yaw=8, width=9.5, fore=2),
                    bell=(sho[0] + 15.0, sho[1] - 4.0, 15.8), grips={'F': (0.0, 6.0, 0.0)},
                    free={'B': ('hang', 0)}, poles={'F': (-0.3, -0.95, 0.0)}))
    sho = sho_of(0.0, 57.0, 6)
    out.append(spec((0.0, 57.0), lean=6, feet=stance(yaw=8, width=9.5, fore=2),
                    bell=(sho[0] + 16.0, sho[1] - 3.0, 15.8), grips={'F': (0.0, 6.0, 0.0)},
                    free={'B': ('hang', 0)}, poles={'F': (-0.3, -0.95, 0.0)}))
    sho = sho_of(0.0, 66.4, -2)
    out.append(spec((0.0, 66.4), lean=-2, feet=stance(yaw=8, width=9.0, fore=2),
                    bell=(sho[0] + 15.0, sho[1] + 18.0, 15.8), grips={'F': (0.0, -8.0, 0.0)},
                    free={'B': ('hang', 0)}, poles={'F': (0.45, -0.85, 0.0)}))
    ang, woff, grips = hold(174, 1.0)
    out.append(spec((0.0, 66.4), lean=-2, feet=stance(yaw=8, width=9.0, fore=2),
                    armang=ang, woff=woff, grips=grips, free={'B': ('hang', 0)},
                    poles={'F': (-0.25, 0.9, -0.2)}))
    return out


def bent_row():
    """Bent-over row: hinge to ~45 degrees with a flat back and soft knees, let
    the bell hang, then row it up to the ribs and squeeze the shoulder blade.
    Working arm = F."""
    out = []
    for deg, lift in [(0, 0.0), (10, 0.35), (22, 0.7), (30, 1.0)]:
        px, py, lean = -14.0, 58.0, 52.0
        sho = sho_of(px, py, lean)
        ang, woff, grips = hold(deg, 0.0)
        hang = (sho[0] - 1.0, sho[1] - REACH - GRIP + 0.5, 15.8)
        ribs = (sho[0] + 3.0, sho[1] - 24.0, 15.8)
        bell = tuple(hang[i] + (ribs[i] - hang[i]) * lift for i in range(3))
        if lift >= 1.0:
            out.append(spec((px, py), lean=lean, feet=stance(yaw=10, width=10, fore=0),
                            bell=bell, grips={'F': GRIPV}, free={'B': ('hang', 0)},
                            poles={'F': (-0.95, 0.3, -0.2)}))
        else:
            out.append(spec((px, py), lean=lean, feet=stance(yaw=10, width=10, fore=0),
                            armang=ang, woff=woff, grips=grips,
                            free={'B': ('hang', 0)},
                            poles={'F': (-0.7, -0.5, -0.2)}))
    return out


def floor_press():
    """Floor press: lying on the back with the knees bent and feet flat, the
    elbow rests on the floor and pressed the bell straight up. Working arm = F."""
    out = []
    feet = flat(26.0, 12.0, 10.0)
    P = (12.0, 9.0)
    sho = sho_of(P[0], P[1], -90)
    for bell in [(sho[0] + 1.0, 38.0, 39.0), (sho[0] + 1.0, 54.0, 30.0),
                 (sho[0] + 1.0, 66.0, 16.0)]:
        out.append(spec(P, lean=-90, feet=feet, bell=bell,
                        grips={'F': (0.0, -GRIP, 0.0)},
                        free={'B': (-18.0, 5.0, -28.0)},
                        poles={'F': (0.0, -0.55, 0.85), 'B': (-0.2, -0.9, -0.3)}))
    return out


def pushup_kb():
    """Crush push-up: high plank with both hands crushing the bell handle on the
    floor; the chest lowers to the bell and drives back up.  The body stays one
    straight line from head to heels."""
    out = []
    BELL = (31.0, 10.4, 0.0)
    AX = -47.0

    def plank(sh_y):
        L = A_SHANK + A_THIGH + A_TRUNK
        dx = math.sqrt(max(1.0, L * L - (sh_y - A_ANKLE) ** 2)) * 0.999
        sx = AX + dx
        hx = AX + (A_SHANK + A_THIGH) / L * dx
        hy = A_ANKLE + (A_SHANK + A_THIGH) / L * (sh_y - A_ANKLE)
        lean = math.degrees(math.atan2(sx - hx, sh_y - hy))
        return (hx, hy), lean

    for sh_y in (66.0, 57.0, 49.0, 45.0):
        (hx, hy), lean = plank(sh_y)
        out.append(spec((hx, hy), lean=lean, feet=flat(AX, 7.0, 6.0), bell=BELL,
                        grips={'F': (0.0, GRIP, 7.0), 'B': (0.0, GRIP, -7.0)},
                        poles={'F': (-0.9, 0.3, 0.35), 'B': (-0.9, 0.3, -0.35)},
                        head=(-10 if sh_y < 50 else -4)))
    return out


def plank_pass():
    """Plank bell pass: high plank, the bell on the floor under the chest is
    passed hand to hand.  The free arm props the plank while the other hands the
    bell across and sets it down on the far side."""
    out = []
    L = A_SHANK + A_THIGH + A_TRUNK
    AX = -47.0
    sh_y = 64.5
    dx = math.sqrt(max(1.0, L * L - (sh_y - A_ANKLE) ** 2)) * 0.999
    sx = AX + dx
    hx = AX + (A_SHANK + A_THIGH) / L * dx
    hy = A_ANKLE + (A_SHANK + A_THIGH) / L * (sh_y - A_ANKLE)
    lean = math.degrees(math.atan2(sx - hx, sh_y - hy))
    bx = sx + 0.5
    by = 10.4
    propF = (sx - 0.5, 5.0, 11.0)
    propB = (sx - 0.5, 5.0, -11.0)
    K = [  # bell z, holder
        (14.0, 'F'), (5.0, 'F'), (0.0, 'F'), (0.0, 'B'), (-5.0, 'B'), (-14.0, 'B'),
    ]
    for bz, holder in K:
        other = 'B' if holder == 'F' else 'F'
        out.append(spec((hx, hy), lean=lean, feet=flat(AX, 7.0, 6.0), bell=(bx, by, bz),
                        grips={holder: (0.0, GRIP, 0.0)},
                        free={other: (propF if other == 'F' else propB)},
                        poles={'F': (-0.15, -1.0, 0.25), 'B': (-0.15, -1.0, -0.25)}))
    return out


def halo():
    """Halo: the bell circles the head, kept close: across the chest, past the
    working ear, behind the head, past the far ear and back. Working arm = F."""
    out = []
    C = (0.0, 111.0, 0.0)
    for ang in (0, 72, 144, 216, 288):
        a = math.radians(ang)
        bell = (C[0] + 21.0 * math.sin(a), C[1], C[2] + 21.0 * math.cos(a))
        out.append(spec((0.0, 66.4), lean=0, feet=stance(yaw=8, width=9.5, fore=2),
                        bell=bell, grips={'F': (0.0, 12.0, 0.0)},
                        free={'B': ('hang', 0)},
                        poles={'F': (0.0, -0.8, -0.4)}))
    return out


# ================================================================ FLOOR / CORE
def hip_thrust():
    """Hip thrust: upper back on the floor, feet flat, bell cupped on the hips --
    drive the hips up until shoulder, hip and knee line up, then lower."""
    out = []
    feet = flat(24.0, 10.0, 8.0)
    for py in (14.5, 20.0, 25.5, 30.0, 32.0, 30.0, 25.5, 20.0):
        c = max(-0.95, min(-0.05, (8.0 - py) / A_TRUNK))
        lean = -math.degrees(math.acos(c))
        out.append(spec((0.0, py), lean=lean, feet=feet,
                        bell=(0.5, py + 4.0, 0.0),
                        grips={'F': (0.0, 2.0, 12.0), 'B': (0.0, 2.0, -12.0)},
                        poles={'F': (0.2, -0.9, 0.4), 'B': (0.2, -0.9, -0.4)}))
    return out


def pullover():
    """Pullover: lying on the back with the feet flat and the arms long, sweep the
    bell from over the chest back to the floor behind the head and bring it back.
    (Angles are the straight-arm direction from straight down: 180 = over the
    chest, 250 = stretched out behind the head.)"""
    out = []
    feet = flat(34.0, 12.0, 10.0)
    for deg in (180, 198, 216, 236, 252):
        ang, woff, grips = hold(deg, 0.97, two=True, wh=9.0)
        out.append(spec((16.0, 9.0), lean=-90, feet=feet,
                        armang=ang, woff=woff, grips=grips))
    return out


def leg_raise():
    """Kettlebell leg raise: lying on the back with the bell locked out over the
    chest in both hands; the legs lift from flat to above vertical and lower
    again without arching the back."""
    out = []
    ang, woff, grips = hold(180, 1.0, two=True, wh=8.0)
    P = (20.0, 9.0)
    L = A_THIGH + A_SHANK
    for deg in (0, 30, 58, 80, 96):
        a = math.radians(deg)
        if deg == 0:
            ax = P[0] - math.sqrt(max(1.0, (L * 0.997) ** 2 - (9.0 - A_ANKLE) ** 2))
            ay = A_ANKLE
        else:
            ax = P[0] - L * 0.997 * math.cos(a)
            ay = 9.0 + L * 0.997 * math.sin(a)
        # toes pulled back toward the shin: foot roughly perpendicular to the leg
        fa = a + math.radians(80)
        tx, ty = ax + A_FOOT * math.cos(fa), ay + A_FOOT * math.sin(fa)
        feet = {'F': ((ax, ay, 9.0), (tx, ty, 9.0)),
                'B': ((ax, ay, -9.0), (tx, ty, -9.0))}
        out.append(spec(P, lean=-90, feet=feet, armang=ang, woff=woff, grips=grips))
    return out


def russian_twist():
    """Russian twist: seated, torso leaned back and tall, heels down; rotate the
    ribcage and swing the bell from one side to the other and back."""
    out = []
    feet = flat(24.0, 12.0, 10.0)
    px, py, lean = 0.0, 14.0, -34.0
    sho = sho_of(px, py, lean)
    u = upv(lean)
    F = cross(u, (0.0, 0.0, 1.0))
    for tw in (0.0, 54.0, 0.0, -54.0, 0.0):
        off = (F[0] * 22.0 + u[0] * 2.0, F[1] * 22.0 + u[1] * 2.0, F[2] * 22.0 + u[2] * 2.0)
        o = rot_about(off, u, tw)
        bell = (sho[0] + o[0], sho[1] + o[1], sho[2] + o[2])
        out.append(spec((px, py), lean=lean, twist=tw, feet=feet, bell=bell,
                        grips={'F': (0.0, 9.0, 8.0), 'B': (0.0, 9.0, -8.0)},
                        poles={'F': (-0.3, -0.85, 0.3), 'B': (-0.3, -0.85, -0.3)}))
    return out


def side_plank():
    """Side plank: on the right forearm and the edges of the feet, the top hand
    holds the bell at the chest -- the hips sag, then drive up until the body is
    one straight line.  Rolled 90 degrees, so the side view carries it."""
    out = []
    px = 0.0
    for py in (20.0, 25.0, 29.8):
        ankF, ankB = (-53.0, 9.5, 0.0), (-58.0, 4.6, 0.0)
        feet = {'F': (ankF, toe_point(ankF, (0.95, -0.22, 0.12))),
                'B': (ankB, toe_point(ankB, (0.95, -0.18, -0.06)))}
        sho_x = px + A_TRUNK
        wB = (sho_x + 20.0, 5.0, -1.0)
        out.append(spec((px, py, 0.0), lean=90.0, roll=-90.0, feet=feet,
                        bell=(sho_x - 10.0, py + 4.0, 11.0),
                        grips={'F': (0.0, 6.0, -10.0)},
                        free={'B': wB},
                        poles={'F': (-0.2, -0.9, 0.35), 'B': (0.3, -0.9, -0.3)}))
    return out


def tgu():
    """Turkish get-up: bell locked out over the working shoulder, roll up to the
    elbow, post the free hand, bridge, sweep the trailing leg through to a
    half-kneel and stand.  Working arm = F keeps the bell vertical throughout;
    the app plays the sequence out and back (up, then down)."""
    out = []
    ang, woff, grips = hold(176, 1.0, wh=0.0)

    def fk(fx, bx, bent_b=False):
        """Feet for the floor phase: F foot flat, B leg long with toes up."""
        fa = (fx, A_ANKLE, 9.0)
        ba = (bx, A_ANKLE, -8.0)
        return {'F': (fa, toe_at(fa, 8)), 'B': (ba, toe_up(ba))}

    # 0 supine: bell up, working-side knee bent, other leg long
    out.append(spec((0.0, 9.0), lean=-90.0, feet=fk(22.0, 60.0),
                    armang=ang, woff=woff, grips=grips, free={'B': 'hang'},
                    poles={'F': (-0.5, 0.8, -0.3)}))
    # 1 roll up onto the free elbow
    out.append(spec((0.0, 12.0), lean=-52.0, feet=fk(22.0, 57.0),
                    armang=ang, woff=woff, grips=grips,
                    free={'B': (-22.0, 6.0, -14.0)},
                    poles={'F': (-0.5, 0.8, -0.3), 'B': (-0.4, -0.85, -0.3)}))
    # 2 post the free hand, hips still low
    out.append(spec((-2.0, 14.0), lean=-38.0, feet=fk(24.0, 51.0),
                    armang=ang, woff=woff, grips=grips,
                    free={'B': (-16.0, 5.0, -16.0)},
                    poles={'F': (-0.5, 0.8, -0.3), 'B': (-0.35, -0.9, -0.25)}))
    # 3 bridge: hips high on the posted hand and the front foot
    out.append(spec((0.0, 24.0), lean=-40.0, feet=fk(28.0, 51.0),
                    armang=ang, woff=woff, grips=grips,
                    free={'B': (-12.0, 5.0, -16.0)},
                    poles={'F': (-0.5, 0.8, -0.3), 'B': (-0.35, -0.9, -0.25)}))
    # 4 half-kneel: trailing shin flat on the floor, torso upright
    fa = (26.0, A_ANKLE, 9.0)
    ba = (-30.0, A_ANKLE, -10.0)
    out.append(spec((0.0, 33.0), lean=-4.0,
                    feet={'F': (fa, toe_at(fa, 4)), 'B': (ba, toe_at(ba, 0))},
                    armang=ang, woff=woff, grips=grips, free={'B': ('hang', 0)}))
    # 5 rise through the front leg
    fa = (22.0, A_ANKLE, 9.0)
    ba = (-14.0, A_ANKLE, -10.0)
    out.append(spec((4.0, 50.0), lean=0.0,
                    feet={'F': (fa, toe_at(fa, 4)), 'B': (ba, toe_at(ba, 0))},
                    armang=ang, woff=woff, grips=grips, free={'B': ('hang', 0)}))
    # 6 stand tall, feet brought in
    out.append(spec((0.0, 66.4), lean=0.0, feet=stance(yaw=8, width=9.0, fore=1),
                    armang=ang, woff=woff, grips=grips, free={'B': ('hang', 0)}))
    return out


# =============================================================== SINGLE-LEG
def sl_rdl():
    """Single-leg deadlift: stand on the B leg, hinge at the hip with the F leg
    stretching back until torso and leg are level, bell hanging under the
    shoulder.  Working arm = F; the F leg travels with it."""
    out = []
    B_ANK = (2.0, A_ANKLE, -8.0)
    K = [  # pelvis_x, pelvis_y, lean, F ankle (airborne), F toe dir
        (0.0, 66.2, 2, (2.0, A_ANKLE, 9.0), None),
        (-3.0, 65.4, 18, (-12.0, 22.0, 9.0), (-0.72, -0.69, 0.0)),
        (-9.0, 62.0, 42, (-34.0, 30.0, 8.0), (-0.90, -0.44, 0.0)),
        (-14.0, 59.0, 64, (-52.0, 36.0, 7.0), (-0.97, -0.22, 0.0)),
        (-16.0, 57.5, 76, (-58.0, 38.0, 6.0), (-0.985, -0.17, 0.0)),
    ]
    for px, py, lean, fa, d in K:
        f_toe = toe_at(fa, 8) if d is None else toe_point(fa, d)
        ang, woff, grips = hold(0, 0.0)
        out.append(spec((px, py), lean=lean,
                        feet={'F': (fa, f_toe), 'B': (B_ANK, toe_at(B_ANK, 8))},
                        armang=ang, woff=woff, grips=grips,
                        free={'B': free_swing(0, 6.0)},
                        poles={'F': (-0.5, -0.8, 0.0), 'B': (-0.9, -0.2, 0.0)},
                        head=(-8 if lean > 50 else 0)))
    return out


# ================================================================== REGISTRY
ALL = {
    'swing': swing, 'sa-swing': sa_swing, 'alt-sa-swing': alt_sa_swing,
    'snatch': snatch, 'tgu': tgu, 'sumo-row': sumo_row,
    'clean-press': clean_press, 'thruster': thruster, 'curl': curl,
    'press': press, 'floor-press': floor_press, 'pushup-kb': pushup_kb,
    'bent-row': bent_row, 'halo': halo, 'suitcase-deadlift': suitcase_deadlift,
    'deadlift': deadlift, 'overhead-squat': overhead_squat,
    'goblet-squat': goblet_squat, 'split-squat': split_squat,
    'sumo-squat': sumo_squat, 'hip-thrust': hip_thrust,
    'lateral-lunge': lateral_lunge, 'pullover': pullover,
    'side-plank': side_plank, 'leg-raise': leg_raise,
    'russian-twist': russian_twist, 'plank-pass': plank_pass,
    'push-press': push_press, 'sl-rdl': sl_rdl,
}

# wall-clock milliseconds for ONE rep; the app turns this into `seg` per interval
TEMPO = {
    'swing': 2000, 'sa-swing': 2000, 'alt-sa-swing': 3200, 'snatch': 2800,
    'tgu': 9000, 'sumo-row': 2400, 'clean-press': 3400, 'thruster': 3600,
    'curl': 2400, 'press': 2800, 'floor-press': 2600, 'pushup-kb': 2600,
    'bent-row': 2400, 'halo': 2600, 'suitcase-deadlift': 3000,
    'deadlift': 3000, 'overhead-squat': 3600, 'goblet-squat': 3200,
    'split-squat': 3000, 'sumo-squat': 3200, 'hip-thrust': 2600,
    'lateral-lunge': 3000, 'pullover': 3000, 'side-plank': 4200,
    'leg-raise': 3000, 'russian-twist': 2600, 'plank-pass': 3000,
    'push-press': 2400, 'sl-rdl': 3200,
}
