"""Exercise keyframes, authored in 3D anatomical space.

Author axes (see rig.py):  +x forward (figure faces +x) · +y up from the floor
· +z the figure's LEFT.  One spec per keyframe -> rig solves the joints (IK keeps
bones rigid, feet planted) -> emitted into BOTH the side and the front view, so
the two angles can never disagree.

Grip offsets are wrist-minus-bell, in author units.  kbSvg draws the handle ~24
above the ball centre, so a hand on the handle sits ~19 above the ball centre.
"""
import math
from rig import A_ANKLE, A_FOOT, A_THIGH, A_SHANK

GRIP = (0.0, 17.0, 0.0)          # wrist -> bell centre: hand wrapped on the handle


def v3(p, z=0.0):
    """Promote a 2-tuple author point to 3D (z defaults to the sagittal plane)."""
    if len(p) == 3:
        return tuple(p)
    return (p[0], p[1], z)

STAND_FEET = {'F': (2.0, A_ANKLE, 8.0), 'B': (2.0, A_ANKLE, -8.0)}


def toe_at(ankle, yaw=0.0, flat=True):
    """Toe target for a foot planted on the floor, turned `yaw` deg outward."""
    if not flat:
        return None
    a = math.radians(yaw)
    run = math.sqrt(max(1.0, A_FOOT * A_FOOT - ankle[1] * ankle[1]))
    return (ankle[0] + run * math.cos(a), 0.0, ankle[2] + run * math.sin(a))


def stance(yaw=0.0, width=8.0, fore=2.0):
    """Both feet planted, toes turned `yaw` deg out, `width` half-width apart."""
    out = {}
    for side, sgn in (('F', 1.0), ('B', -1.0)):
        ank = (fore, A_ANKLE, sgn * width)
        out[side] = (ank, toe_at(ank, sgn * yaw))
    return out


def spec(pelvis, lean=0.0, lat=0.0, feet=None, bell=None, grips=None,
         free=None, poles=None, head=0.0, toes=None):
    f, t = {}, {}
    if feet:
        for side, v in feet.items():
            if isinstance(v, tuple) and len(v) == 2 and isinstance(v[1], tuple):
                f[side], t[side] = v3(v[0]), v3(v[1])
            else:
                f[side] = v3(v)
    s = {'pelvis': v3(pelvis), 'lean': lean, 'lat': lat}
    if f:
        s['feet'] = f
    if t:
        s['toes'] = t
    if bell is not None:
        s['bell'] = v3(bell)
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
    return s


# =============================================================== BATCH 1 =====
# hinge / pull family ---------------------------------------------------------

def swing():
    """Two-hand swing.  Reversal points are the two ends of one rep: the bell
    hikes back between the legs, then floats to chest height.  Arms stay straight
    the whole way -- the shoulders are the pendulum pivot."""
    out = []
    # pelvis x/y, torso lean, bell centre
    K = [(-18, 56, 52, (2, 26)),
         (-13, 58, 45, (8, 30)),
         (-7, 60, 34, (26, 44)),
         (-2, 61, 20, (40, 66)),
         (0, 62, 10, (40, 84))]
    for px, py, lean, b in K:
        # two hands straddle the bell: wrists angle inboard so a straight arm
        # from each shoulder still reaches the handle on the midline
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9, fore=1),
                        bell=b, grips={'F': (0, 17, 8), 'B': (0, 17, -8)},
                        poles={'F': (-1, 0, 0), 'B': (-1, 0, 0)}))
    return out


def deadlift():
    """Two-hand KB deadlift: bell rolls off the floor, hips hinge, stand tall.
    Same hinge as the swing but the bell starts ON the floor and the torso stays
    longer, with the shins vertical."""
    out = []
    # shoulders stay OVER the bell (hips hinge back behind it) and the arms
    # hang straight: bell centre = shoulder centre minus ~55 (arm 38 + grip 17)
    K = [(-26, 50, 56, (2, 14)),      # bell on the floor, deep hinge, arms long
         (-18, 54, 48, (7, 22)),
         (-10, 58, 38, (11, 30)),
         (-4, 61, 22, (9, 38)),
         (0, 62, 6, (4, 41))]         # stand tall, bell at the thighs
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean, feet=stance(yaw=10, width=9, fore=0),
                        bell=b, grips={'F': (0, 17, 8), 'B': (0, 17, -8)},
                        poles={'F': (-1, 0, 0), 'B': (-1, 0, 0)}))
    return out


def snatch():
    """One-arm snatch, unilateral.  Bell hikes back, explodes overhead in one
    motion and locks out with the biceps by the ear.  Working arm = F."""
    K = [(-10, 57, 34, (4, 34), None),
         (-5, 59, 26, (16, 46), None),
         (-1, 61, 14, (24, 74), None),
         (0, 62.5, 2, (14, 104), None),
         (0, 62.5, 0, (8, 115, 4), None)]
    out = []
    for px, py, lean, b, _ in K:
        # bell drifts forward at the top so it clears the head in side view
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9, fore=0),
                        bell=b, grips={'F': GRIP},
                        free={'B': 'hang'},
                        poles={'F': (-1, 0, -0.4)}))
    return out


def sumo_row():
    """Sumo deadlift high row / high pull: wide stance, bell pulled to the
    ribs and elbows driving high, then controlled back down."""
    out = []
    K = [(0, 40, 55, (0, 24)),
         (0, 50, 44, (4, 40)),
         (0, 58, 28, (16, 66)),
         (0, 60, 14, (22, 82)),
         (0, 60, 30, (10, 56)),
         (0, 46, 50, (2, 28))]
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean,
                        feet=stance(yaw=38, width=18, fore=0),
                        bell=b, grips={'F': GRIP, 'B': GRIP},
                        poles={'F': (-1, 0, -0.3), 'B': (-1, 0, 0.3)}))
    return out


def clean_press():
    """Clean to the rack (bell on the forearm, knuckles up, elbow high) then a
    strict press overhead.  Working arm = F; the other arm hangs."""
    K = [(-16, 48, 58, (2, 18)),       # bell low off the floor, deep hinge
         (-2, 60, 24, (14, 44)),       # extension, bell rising
         (0, 62, 8, (16, 78)),         # rack: bell at the chest, elbow high
         (0, 62.5, 2, (16, 86)),
         (0, 62.5, 0, (13, 112)),      # press overhead
         (0, 62.5, 0, (7, 117))]       # lockout, inboard of the head
    out = []
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9, fore=0),
                        bell=b, grips={'F': (0, 15, 6)},
                        free={'B': 'hang'},
                        poles={'F': (-0.9, -0.5, -0.3)}))
    return out


def thruster():
    """Squat to press (thruster): drop into a full squat with the bell racked,
    then stand and press overhead in one continuous motion."""
    K = [(0, 61.5, 4, (15, 84)),       # standing, bell racked
         (0, 46, 16, (15, 68)),        # sinking
         (0, 34, 26, (15, 56)),        # bottom of the squat
         (0, 44, 18, (15, 66)),
         (0, 58, 6, (15, 80)),
         (0, 61.5, 0, (12, 108)),      # press
         (0, 61.5, 0, (8, 116))]       # lockout
    out = []
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean,
                        feet=stance(yaw=22, width=14, fore=2),
                        bell=b, grips={'F': (0, 15, 7), 'B': (0, 15, -7)},
                        poles={'F': (-0.9, -0.5, -0.3), 'B': (-0.9, -0.5, 0.3)}))
    return out


def overhead_squat():
    """Overhead squat: goblet-squat depth with the bell locked out overhead.

    The bell is pinned over the MIDFOOT (author x=10 -- the planted foot runs
    from the ankle at x=2 to the toe near x=18) instead of tracking the
    shoulders.  That is the whole balance principle of the lift: the torso
    pitches forward underneath the bell while the bell stays over the base of
    support.  Height is derived per frame as shoulder_y + 23, because arm reach
    39.2 minus the goblet grip offset 14 leaves only ~25 of clearance -- 23
    keeps 0.9 in hand of the limit while clearing the head by more than snatch
    or clean-press do.  Same stance, poles and 7-frame down-up cycle as
    goblet_squat; both hands stay on the one bell, so this is bilateral."""
    out = []
    # pelvis x/y, torso lean, bell centre (x, y, z) -- x pinned over the midfoot,
    # y = shoulder centre + 23 for that frame
    K = [(0, 61.5, 6, (10, 118.3, 0)),
         (0, 50, 12, (10, 106.2, 0)),
         (0, 38, 20, (10, 92.9, 0)),
         (0, 32, 26, (10, 85.5, 0)),      # bottom -- shoulders forward, bell back
         (0, 40, 18, (10, 95.3, 0)),
         (0, 56, 8, (10, 112.7, 0)),
         (0, 61.5, 4, (10, 118.4, 0))]
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean,
                        feet=stance(yaw=20, width=14, fore=2),
                        bell=b, grips={'F': (0, 14, 9), 'B': (0, 14, -9)},
                        poles={'F': (-0.8, -0.6, -0.2), 'B': (-0.8, -0.6, 0.2)}))
    return out


def goblet_squat():
    """Goblet squat: bell held at the chest, elbows inside the knees, depth to
    parallel or below, torso stays tall."""
    K = [(0, 61.5, 6, (22, 84)),
         (0, 50, 12, (22, 72)),
         (0, 38, 20, (22, 60)),
         (0, 32, 26, (22, 54)),       # bottom
         (0, 40, 18, (22, 62)),
         (0, 56, 8, (22, 78)),
         (0, 61.5, 4, (22, 84))]
    out = []
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean,
                        feet=stance(yaw=20, width=14, fore=2),
                        bell=b, grips={'F': (0, 14, 9), 'B': (0, 14, -9)},
                        poles={'F': (-0.8, -0.6, -0.2), 'B': (-0.8, -0.6, 0.2)}))
    return out


def sumo_squat():
    """Sumo squat: very wide stance, toes well out, knees tracking over the
    toes, bell hung between the feet or racked at the chest."""
    K = [(0, 60, 6, (16, 80)),
         (0, 50, 14, (16, 68)),
         (0, 38, 22, (16, 56)),
         (0, 31, 28, (16, 49)),       # bottom, thighs below parallel
         (0, 40, 20, (16, 58)),
         (0, 56, 8, (16, 74)),
         (0, 60, 4, (16, 80))]
    out = []
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean,
                        feet=stance(yaw=45, width=22, fore=2),
                        bell=b, grips={'F': (0, 14, 9), 'B': (0, 14, -9)},
                        poles={'F': (-0.8, -0.6, -0.2), 'B': (-0.8, -0.6, 0.2)}))
    return out


BATCH1 = {'swing': swing, 'deadlift': deadlift, 'snatch': snatch,
          'sumo-row': sumo_row, 'clean-press': clean_press, 'thruster': thruster,
          'goblet-squat': goblet_squat, 'sumo-squat': sumo_squat,
          'overhead-squat': overhead_squat}


# =============================================================== BATCH 2 =====
# floor / ground family -------------------------------------------------------

def halo():
    """Halo: the bell circles the head at arm's length -- chest, face, past the
    working ear, behind the head, across to the far side, back to the chest.
    Keep it close."""
    out = []
    # bell centres: chest, face, working side, behind, far side
    B = [(16, 86, 0), (24, 98, 0), (2, 98, 20), (-18, 96, 0), (2, 96, -16)]
    for b in B:
        out.append(spec((0, 62.5), lean=0, feet=stance(yaw=8, width=9, fore=1),
                        bell=b, grips={'F': GRIP}, free={'B': 'hang'},
                        poles={'F': (-1, 0, 0)}))
    return out


def pullover():
    """Kettlebell pullover: lie on the back, feet flat, and lower the bell in a
    long arc from over the chest to behind the head, then draw it back up. The
    stretch through the lats and abs is the point, so the arms stay extended
    throughout rather than bending at the elbow.

    Head toward -x, chest to the ceiling (lean -90).  The bell is generated on a
    circle about the shoulder centre rather than hand-placed: at lean -90 that
    centre sits at (-22, 9, 0) and a radius of 21 puts the wrist 38.8 from the
    shoulder -- inside the 39.2 reach with the same 0.4 margin leg_raise
    already ships.  Keeping the grip radial (17 along the same direction as the
    bell) is what holds the arms straight as the angle sweeps; a fixed world
    grip would let the elbow collapse as the bell travels back."""
    out = []
    feet = {'F': ((30, A_ANKLE, 12.0), (47.3, 0.0, 12.0)),
            'B': ((30, A_ANKLE, -12.0), (47.3, 0.0, -12.0))}
    SHO = (-22.0, 9.0, 0.0)   # shoulder centre for pelvis (12, 9) at lean -90
    R = 21.0                  # shoulder -> bell; arms extended
    # sweep angle: 90 is straight up over the chest, 156 is the deep stretch
    # low behind the head.  Down and back up, last frame just past the first.
    for th in (90, 112, 134, 156, 134, 112, 92):
        a = math.radians(th)
        rx, ry = math.cos(a), math.sin(a)
        out.append(spec((12, 9), lean=-90, feet=feet,
                        bell=(SHO[0] + R * rx, SHO[1] + R * ry, 0.0),
                        grips={'F': (17.0 * rx, 17.0 * ry, 7.0),
                               'B': (17.0 * rx, 17.0 * ry, -7.0)}))
    return out


def floor_press():
    """Floor press: lie on the back, feet flat, bell racked over the chest with
    the elbow flared out; press to a vertical lockout, lower under control.
    Head toward -x, chest to the ceiling (lean -90)."""
    out = []
    feet = {'F': ((30, A_ANKLE, 12.0), (47.3, 0.0, 12.0)),
            'B': ((30, A_ANKLE, -12.0), (47.3, 0.0, -12.0))}
    # bell centre + F grip (wrist = bell + grip); the range is short because the
    # shoulder is on the floor -- the elbow straightening carries the movement
    K = [((-16, 26, 8), (0, 12, 3)),
         ((-19, 30, 6), (0, 13, 4)),
         ((-22, 35, 8), (0, 12, 3))]
    for b, g in K:
        out.append(spec((12, 9), lean=-90, feet=feet,
                        bell=b, grips={'F': g},
                        free={'B': ('dir', (88, 0), (92, 0))},
                        poles={'F': (0, -0.2, 0.98)}))
    return out


def plank_pass():
    """Plank bell pass: forearm plank over the bell; pass it hand-to-hand
    UNDER the body, from under the chest to under the hips."""
    out = []
    feet = {'F': ((-34.0, A_ANKLE, 3.0), (-51.3, 0.0, 3.0)),
            'B': ((-34.0, A_ANKLE, -3.0), (-51.3, 0.0, -3.0))}
    # (bell, hand that holds it, that hand's wrist, support hand's wrist)
    K = [((45, 13, 10), 'F', (46, 6, 14), (63, 5, -18)),
         ((36, 13, 0), 'B', (40, 6, -4), (46, 6, 14)),
         ((28, 13, -10), 'B', (30, 6, -13), (63, 5, 18))]
    for b, hand, w_hold, w_sup in K:
        grip = tuple(w_hold[k] - b[k] for k in range(3))
        out.append(spec((18.4, 25.5), lean=68.4, feet=feet, bell=b,
                        grips={hand: grip},
                        free={'B' if hand == 'F' else 'F': w_sup},
                        poles={'F': (0.1, -1, 0.3), 'B': (0.1, -1, -0.3)}))
    return out


def side_plank():
    """Side plank: forearm down under the shoulder, bell hugged to the chest
    with the top arm; hips sag low, then drive up until the body is one line.
    The rig has no roll axis, so the side view carries the pose."""
    out = []
    feet = {'F': ((-42.0, A_ANKLE, 3.0), (-59.3, 0.0, 3.0)),
            'B': ((-42.0, A_ANKLE, -3.0), (-59.3, 0.0, -3.0))}
    # (pelvis x, pelvis y, bell centre, B grip)
    K = [(10, 8, (50, 18, 2), (0, 15, -4)),
         (10, 14, (50, 24, 2), (0, 15, -4)),
         (12, 19.9, (52, 30, 2), (0, 15, -4))]
    for px, py, b, gb in K:
        out.append(spec((px, py), lean=70, feet=feet, bell=b,
                        grips={'B': gb}, free={'F': (56, 5, 17)},
                        poles={'F': (0.2, -1, 0.3), 'B': (-0.7, -0.4, 0)}))
    return out


def leg_raise():
    """Leg raise: lie on the back, bell held straight up over the chest in both
    hands; raise the legs toward the chest, lower without arching the back."""
    out = []
    bell = (-14, 30, 0)
    # (ankle, toe) -- toes stay dorsiflexed toward the ceiling as legs rise
    K = [((-37, A_ANKLE, 6.0), (-19.7, 0.0, 6.0)),
         ((-14, 42, 6.0), (-20.0, 58.9, 6.0)),
         ((-4, 52, 6.0), (-10.0, 68.9, 6.0))]
    for ank, toe in K:
        out.append(spec((20, 9), lean=-90,
                        feet={'F': (ank, toe),
                              'B': ((ank[0], ank[1], -ank[2]),
                                    (toe[0], toe[1], -toe[2]))},
                        bell=bell, grips={'F': (0, 17, 7), 'B': (0, 17, -7)}))
    return out


def russian_twist():
    """Russian twist: sit tall, heels down, torso leaned back; rotate from the
    ribs and swing the bell side to side without rounding the back.  The rig
    has no twist axis, so the lean (`lat`) stands in for the rotation."""
    out = []
    feet = {'F': ((16.0, A_ANKLE, 12.0), (33.3, 0.0, 12.0)),
            'B': ((16.0, A_ANKLE, -12.0), (33.3, 0.0, -12.0))}
    # (lat, bell, F grip, B grip) -- F-side extreme, mid, B-side extreme
    K = [(-26, (-8, 36, 18), (0, 15, -2), (0, 15, 2)),
         (0, (2, 38, 0), (0, 15, 5), (0, 15, -5)),
         (26, (-8, 36, -18), (0, 15, 2), (0, 15, -2))]
    for lat, b, gf, gb in K:
        out.append(spec((-8, 14), lean=-30, lat=lat, feet=feet,
                        bell=b, grips={'F': gf, 'B': gb}))
    return out


BATCH2 = {'halo': halo, 'floor-press': floor_press, 'plank-pass': plank_pass,
          'side-plank': side_plank, 'leg-raise': leg_raise,
          'russian-twist': russian_twist, 'pullover': pullover}


# =============================================================== BATCH 3 =====
# strict unilateral work + floor/bridge family ---------------------------------

def tgu():
    """Turkish get-up: bell in the F hand; roll to the B elbow, post the B
    hand, bridge, sweep the long B leg under -- the front foot ends up on the
    bell side -- then drive through the front foot to stand.  The roll itself
    is abstracted into the sagittal plane: the torso swings supine -> upright
    while the bell stays locked over the shoulder the whole way."""
    out = []
    # f0 supine: bell-side knee up, free leg long, bell stacked over the shoulder
    out.append(spec((0, 9), lean=-90,
                    feet={'F': ((12, A_ANKLE, 8), (29.3, 0, 8)),
                          'B': ((56, A_ANKLE, -8), (73.3, 0, -8))},
                    bell=(-34, 31, 15), grips={'F': GRIP},
                    free={'B': ('dir', (90, -40), (85, -45))},
                    poles={'F': (-1, 0, 0.3)}))
    # f1 sit diagonally up onto the B forearm/hand post
    out.append(spec((-4, 12), lean=-40,
                    feet={'F': ((20, A_ANKLE, 8), (37.3, 0, 8)),
                          'B': ((50, A_ANKLE, -8), (67.3, 0, -8))},
                    bell=(-25.9, 60, 15), grips={'F': GRIP},
                    free={'B': (-28, 6, -17)},
                    poles={'F': (-1, 0, 0.3), 'B': (-0.3, -1, -0.3)}))
    # f2 high bridge: B hand posted, front foot drives, B leg still long
    out.append(spec((2, 22), lean=-45,
                    feet={'F': ((32, A_ANKLE, 8), (49.3, 0, 8)),
                          'B': ((52, A_ANKLE, -8), (69.3, 0, -8))},
                    bell=(-22, 68, 15), grips={'F': GRIP},
                    free={'B': (-25, 7, -17)},
                    poles={'F': (-1, 0, 0.3), 'B': (-0.3, -1, -0.3)}))
    # f3 half-kneel: B knee swept under onto the floor, torso upright
    out.append(spec((0, 30), lean=-5,
                    feet={'F': ((26, A_ANKLE, 8), (43.3, 0, 8)),
                          'B': ((-30, A_ANKLE, -10), (-47.7, 1.5, -10))},
                    bell=(-3, 86, 15), grips={'F': GRIP},
                    free={'B': 'hang'}))
    # f4 rise: front foot planted, B foot swinging in under the body
    out.append(spec((0, 48), lean=0,
                    feet={'F': ((16, A_ANKLE, 8), (33.3, 0, 8)),
                          'B': ((-20, A_ANKLE, -10), (-2.7, 0, -10))},
                    bell=(0, 104, 15), grips={'F': GRIP},
                    free={'B': 'hang'}))
    # f5 stand tall, feet brought in
    out.append(spec((0, 62), lean=0,
                    feet={'F': ((2, A_ANKLE, 8), (19.3, 0, 8)),
                          'B': ((-6, A_ANKLE, -8), (11.3, 0, -8))},
                    bell=(5, 116, 15), grips={'F': GRIP},
                    free={'B': 'hang'}))
    return out


def curl():
    """Curl: elbows pinned to the ribs -- the bell swings from the side to the
    chest on a fixed elbow; no swing, no arch."""
    out = []
    for b in [(4, 41, 15), (9, 58, 15), (14, 74, 15), (9, 58, 15), (4, 41, 15)]:
        out.append(spec((0, 62.5), lean=0, feet=stance(yaw=6, width=9, fore=1),
                        bell=b, grips={'F': GRIP}, free={'B': 'hang'},
                        poles={'F': (-0.85, -0.5, -0.1)}))
    return out


def press():
    """Press: ribs stacked over the wrists -- the bell starts at the shoulder
    and drives up in one straight line to a full lockout."""
    out = []
    for b in [(16, 84, 15), (15, 100, 15), (15, 115, 15),
              (15, 100, 15), (16, 84, 15)]:
        out.append(spec((0, 62.5), lean=0, feet=stance(yaw=6, width=9, fore=1),
                        bell=b, grips={'F': GRIP}, free={'B': 'hang'},
                        poles={'F': (-0.9, -0.5, 0)}))
    return out


def bent_row():
    """Bent-over row: hinge to ~45 degrees with a flat back, then row the bell
    up under the ribs and squeeze the shoulder blade."""
    out = []
    feet = {'F': ((0, A_ANKLE, 8), (17.3, 0, 8)),
            'B': ((0, A_ANKLE, -8), (17.3, 0, -8))}
    for b in [(18, 18, 15), (15, 42, 15), (9, 60, 15), (15, 42, 15), (18, 18, 15)]:
        out.append(spec((-10, 52), lean=50, feet=feet,
                        bell=b, grips={'F': GRIP}, free={'B': 'hang'},
                        poles={'F': (-0.75, 0.35, -0.25)}))
    return out


def pushup_kb():
    """Crush push-up: hands squeeze the handle between the palms, chest lowers
    until it brushes the bell tops, then drives back up.  The bell stays on the
    floor under the chest -- the elbows do the folding."""
    out = []
    feet = {'F': ((-48, A_ANKLE, 6), (-65.3, 0, 6)),
            'B': ((-48, A_ANKLE, -6), (-65.3, 0, -6))}
    for px, py, lean in [(0, 25, 68.4), (5, 18, 70.0), (0, 25, 68.4)]:
        out.append(spec((px, py), lean=lean, feet=feet,
                        bell=(30, 13, 0),
                        grips={'F': (-3, 17, 7), 'B': (-3, 17, -7)},
                        poles={'F': (-0.85, -0.4, 0.12),
                               'B': (-0.85, -0.4, -0.12)}))
    return out


def split_squat():
    """Split squat: long stance, bell at the chest -- sink the back knee toward
    the floor, then drive up through the front heel."""
    FR = [((-2, 58, 2), (14, A_ANKLE, 8), (-18, A_ANKLE, -8), (12, 76, 0)),
          ((-8, 46, 6), (22, A_ANKLE, 8), (-30, A_ANKLE, -8), (8, 64, 0)),
          ((-14, 36, 10), (26, A_ANKLE, 8), (-38, A_ANKLE, -8), (4, 54, 0))]
    out = []
    for (px, py, lean), fa, ba, b in FR + [FR[1], FR[0]]:
        out.append(spec((px, py), lean=lean,
                        feet={'F': (fa, (fa[0] + 17.3, 0, fa[2])),
                              'B': (ba, (ba[0] + 17.3, 0, ba[2]))},
                        bell=b, grips={'F': (0, 14, 9), 'B': (0, 14, -9)},
                        poles={'F': (-0.8, -0.6, -0.2), 'B': (-0.8, -0.6, 0.2)}))
    return out


def hip_thrust():
    """Hip thrust: upper back on the floor, feet flat close to the body, bell
    resting on the hips and cupped by both hands -- drive the hips up, lower
    with control."""
    out = []
    feet = {'F': ((24, A_ANKLE, 8), (41.3, 0, 8)),
            'B': ((24, A_ANKLE, -8), (41.3, 0, -8))}
    for py, lean in [(18, -100), (23, -105), (28, -114), (23, -105), (18, -100)]:
        out.append(spec((0, py), lean=lean, feet=feet,
                        bell=(-8, py + 9, 0),
                        grips={'F': (1, 6, 6), 'B': (1, 6, -6)}))
    return out


def lateral_lunge():
    """Lateral lunge: bell at the chest -- sit the hips back over one bent leg
    while the other stays long; out to the side and back."""
    FR = [((0, 60, 4), (2, A_ANKLE, 9), (2, A_ANKLE, -9), (15, 78, 0)),
          ((-6, 44, 10), (20, A_ANKLE, 20), (-44, A_ANKLE, -14), (13, 61, 0)),
          ((-10, 36, 12), (22, A_ANKLE, 20), (-48, A_ANKLE, -16), (10, 53, 0))]
    out = []
    for (px, py, lean), fa, ba, b in FR + [FR[1], FR[0]]:
        out.append(spec((px, py), lean=lean,
                        feet={'F': (fa, (fa[0] + 17.3, 0, fa[2])),
                              'B': (ba, (ba[0] + 17.3, 0, ba[2]))},
                        bell=b, grips={'F': (0, 14, 9), 'B': (0, 14, -9)},
                        poles={'F': (-0.8, -0.6, -0.2), 'B': (-0.8, -0.6, 0.2)}))
    return out


BATCH3 = {'curl': curl, 'press': press, 'pushup-kb': pushup_kb,
          'bent-row': bent_row, 'split-squat': split_squat,
          'hip-thrust': hip_thrust, 'lateral-lunge': lateral_lunge}


# =============================================================== BATCH 4 =====
# unilateral additions ---------------------------------------------------------

def sa_swing():
    """Single-arm swing.  Same hinge and bell arc as the two-hand swing, but one
    hand drives the bell and the other hangs free -- so the front view reads as
    one-arm at a glance.  The bell drifts slightly toward the working side (+Z,
    the F shoulder) as it rises, the way it does when the opposite side has no
    bell to balance; the drift is small on purpose, since a single-arm swing
    still travels mostly up the midline.  Working arm = F, matching snatch."""
    out = []
    # pelvis x/y, torso lean, bell centre (x, y, z) -- z drifts out to the working side
    K = [(-18, 56, 52, (2, 26, 2)),
         (-13, 58, 45, (8, 30, 3)),
         (-7, 60, 34, (26, 44, 4)),
         (-2, 61, 20, (40, 66, 5)),
         (0, 62, 10, (40, 84, 6))]
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9, fore=1),
                        bell=b, grips={'F': GRIP},
                        free={'B': 'hang'},
                        poles={'F': (-1, 0, 0)}))
    return out


def suitcase_deadlift():
    """Suitcase deadlift.  Same hinge and stance as the two-hand deadlift, but the
    bell hangs from one hand out to the working side (+Z) instead of straddling
    the midline -- that offset is what makes it a 'suitcase' hold.  The free arm
    stays long for balance and the torso resists being pulled sideways.  The
    offset is held constant because a suitcase deadlift does not drift laterally.
    Working arm = F."""
    out = []
    # bell centre (x, y, z): the two-hand deadlift's path, held a constant 16 out
    # to the working side.  The arm already hangs almost fully extended in the
    # two-hand version (shoulder->wrist 38.0 of 39.2), so the offset costs almost
    # no reach -- measured 38.0 either way.
    K = [(-26, 50, 56, (2, 14, 16)),     # bell on the floor, deep hinge
         (-18, 54, 48, (7, 22, 16)),
         (-10, 58, 38, (11, 30, 16)),
         (-4, 61, 22, (9, 38, 16)),
         (0, 62, 6, (4, 41, 16))]        # stand tall, bell at the thighs
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean, feet=stance(yaw=10, width=9, fore=0),
                        bell=b, grips={'F': GRIP},
                        free={'B': 'hang'},
                        poles={'F': (-1, 0, 0)}))
    return out


BATCH4 = {'sa-swing': sa_swing, 'suitcase-deadlift': suitcase_deadlift}


# =============================================================== BATCH 5 =====
# upper L3 + single-leg hinge -------------------------------------------------

def push_press():
    """Single-arm push press.  Starts at the rack -- ribs stacked over the wrist,
    same as the press -- dips the knees a touch, then drives the bell overhead in
    one motion: the leg drive is what makes it a push press rather than a strict
    press.  Bell path matches the press at rack and lockout, with the dip and the
    re-rack (bell floats back down, soft knees catch it) inserted between.  The
    free arm hangs.  Working arm = F, matching press."""
    out = []
    # pelvis x/y, torso lean, bell centre (x, y, z)
    K = [(0, 62.5, 0, (16, 84, 15)),    # rack: ribs stacked over the wrist
         (0, 57, 3, (16, 80, 15)),      # dip: knees bend, bell yields slightly
         (0, 61, 0, (15, 102, 15)),     # drive: legs extend, bell accelerates up
         (0, 62.5, 0, (15, 115, 15)),   # lockout: full overhead, as the press
         (0, 59, 2, (16, 92, 15))]      # re-rack: bell floats back, knees catch
    for px, py, lean, b in K:
        out.append(spec((px, py), lean=lean, feet=stance(yaw=6, width=9, fore=1),
                        bell=b, grips={'F': GRIP}, free={'B': 'hang'},
                        poles={'F': (-0.9, -0.5, 0)}))
    return out


def sl_rdl():
    """Single-leg deadlift.  Stance on the B leg; hinge from the hip and swing the
    F leg up behind until torso and leg are roughly level.  The bell hangs from
    the F hand -- opposite the standing leg -- so bell-forward and leg-back
    see-saw across the hip; the free arm hangs on the stance side.  The stance
    knee stays softly bent (it never locks), and the trailing foot is pointed
    along the working leg so the extension reads as one line, not a dropped foot.
    Working arm = F; the F leg travels with it."""
    out = []
    # pelvis x/y, torso lean, bell centre (x, y, z), F ankle, F toe direction.
    # Airborne toes are emitted exactly A_FOOT along the hip->ankle line so the
    # foot points with the leg (and the foot length is exact by construction);
    # the stand frame keeps the F foot planted, staggered.
    K = [(0, 61, 0, (6, 44, 14), (-5, A_ANKLE, 8), None),
         (-4, 58, 25, (12, 36, 15), (-22, 26, 8), (-0.490, -0.872, 0.0)),
         (-12, 53, 50, (22, 28, 16), (-48, 34, 7), (-0.884, -0.467, -0.025)),
         (-18, 50, 78, (30, 22, 16), (-56, 38, 6), (-0.952, -0.301, -0.050))]
    B_ANK = (2, A_ANKLE, -8)
    for px, py, lean, b, fa, d in K + list(reversed(K[1:3])):
        f_toe = (toe_at(fa, 10) if d is None else
                 tuple(fa[i] + A_FOOT * d[i] for i in range(3)))
        out.append(spec((px, py), lean=lean,
                        feet={'F': (fa, f_toe), 'B': (B_ANK, toe_at(B_ANK, 10))},
                        bell=b, grips={'F': GRIP}, free={'B': 'hang'},
                        poles={'F': (-1, 0, 0)}))
    return out


def alt_sa_swing():
    """Alternating single-arm swing (hand-to-hand switch).  A coordination-heavy
    progression on the single-arm swing: the bell floats up in one hand, hinges
    back down, and is passed hand-to-hand at the hike to drive up the other side.
    Both arms work inside one work block, so this is deliberately NOT unilateral.

    Keyframes run F-top -> F-mid -> hike(F) -> hike(B) -> B-mid -> B-top so the
    ping-pong reversal lands on the two swing tops (natural extremes -- the same
    hand carries the bell up and back down) and the hand-off lands on the low
    hike segment, where both keyframes sit at the bottom and the bell just crosses
    the midline between the hands.  The F arc drifts the bell toward the F side
    (+Z) and the B arc toward the B side (-Z), so the front view reads the switch.
    Working hands alternate F/B; each arc reuses the single-arm swing's hip snap."""
    out = []
    # pelvis x/y, torso lean, bell centre (x, y, z), hand on the handle.
    K = [(0, 62, 10, (40, 84, 6), 'F'),     # F top: bell floated up in F
         (-7, 60, 34, (26, 44, 4), 'F'),    # F mid: hinging back down
         (-18, 56, 52, (2, 26, 2), 'F'),    # hike, F still on the handle
         (-18, 56, 52, (2, 26, -2), 'B'),   # hike, passed hand-to-hand to B
         (-7, 60, 34, (26, 44, -4), 'B'),   # B mid: floating back up
         (0, 62, 10, (40, 84, -6), 'B')]    # B top: bell floated up in B
    for px, py, lean, b, hand in K:
        other = 'B' if hand == 'F' else 'F'
        out.append(spec((px, py), lean=lean, feet=stance(yaw=12, width=9, fore=1),
                        bell=b, grips={hand: GRIP}, free={other: 'hang'},
                        poles={hand: (-1, 0, 0)}))
    return out


BATCH5 = {'push-press': push_press, 'sl-rdl': sl_rdl}
BATCH6 = {'alt-sa-swing': alt_sa_swing}

ALL = dict(BATCH1)
ALL.update(BATCH2)
ALL.update(BATCH3)
ALL.update(BATCH4)
ALL.update(BATCH5)
ALL.update(BATCH6)
ALL['tgu'] = tgu
