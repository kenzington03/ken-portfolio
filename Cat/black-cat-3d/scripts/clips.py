import math, sys
sys.path.insert(0, '/private/tmp/catwork/v3')
from catlib import merge, add, keyed

TAU = 2 * math.pi
sin, cos = math.sin, math.cos

def step(t, t0, t1, a, b, h=0.03):
    """one paw step: (dx, dmeta) from a to b between frames t0..t1 with a lift arc"""
    u = min(1.0, max(0.0, (t - t0) / (t1 - t0)))
    sm = u * u * (3 - 2 * u)
    return (a[0] + (b[0] - a[0]) * sm, h * math.sin(math.pi * u), a[1] + (b[1] - a[1]) * sm, 8 * math.sin(math.pi * u))


# ---------- base poses ----------
# absolute side-view leg angles (deg) for 'fa:' poses: thigh/humerus, shin/forearm, metatarsus/metacarpus, toes
HIND0 = (-106, -119, -57, 0)
FRONT0 = (-115, -88, -62, -6)
DEF = {'fa:FL': FRONT0, 'fa:FR': FRONT0, 'fa:BL': HIND0, 'fa:BR': HIND0,
       'fw:FL': 0, 'fw:FR': 0, 'fw:BL': 0, 'fw:BR': 0}
# cat sitting: hip low, femur forward-down, short tibia back to the hock, whole hind foot flat on the floor
HIND_SIT = (-20, -133, 0, 2)
HIND_LIE = (-5, -129, 0, 2)
STAND = merge(DEF, {
    'b:neck': (0, 0, 0), 'b:head': (0, 0, 0),
    'b:tail_1': (30, 0, 0), 'b:tail_2': (10, 0, 0), 'b:tail_3': (-15, 0, 0), 'b:tail_4': (-25, 0, 0),
})

SIT = merge(DEF, {
    'cog': (-0.04, -0.12), 'cogr': (33, 0, 0),
    'fa:BL': HIND_SIT, 'fa:BR': HIND_SIT, 'fw:BL': 1, 'fw:BR': 1,
    'b:body_1': (2, 0, 0), 'b:body_2': (2, 0, 0), 'b:neck': (16, 0, 0), 'b:head': (-50, 0, 0),
    'b:scapula_left': (-10, 0, 0), 'b:scapula_right': (-10, 0, 0),
    'fs:FL': 1, 'fs:FR': 1, 'f:FL': (0.025, 0, -15, 0), 'f:FR': (0.025, 0, -15, 0),
    'f:BL': (0.095, 0.008, 34, 12), 'f:BR': (0.095, 0.008, 34, 12),
    'b:tail_1': (35, 0, 0), 'b:tail_2': (-50, 60, 0), 'b:tail_3': (0, 50, 0), 'b:tail_4': (0, 40, 0),
})

LIE = merge(DEF, {
    'cog': (-0.02, -0.14), 'cogr': (10, 0, 0),
    'fa:BL': HIND_LIE, 'fa:BR': HIND_LIE, 'fw:BL': 1, 'fw:BR': 1,
    'b:body_1': (0, 0, 0), 'b:body_2': (0, 0, 0), 'b:neck': (15, 0, 0), 'b:head': (-20, 0, 0),
    'fs:FL': 1, 'fs:FR': 1, 'f:FL': (0.065, 0, 52, 0), 'f:FR': (0.06, 0, 52, 0),
    'f:BL': (0.10, 0.012, 52, 12), 'f:BR': (0.10, 0.012, 52, 12),
    'b:tail_1': (58, 0, 0), 'b:tail_2': (-52, 35, 0), 'b:tail_3': (-4, 40, 0), 'b:tail_4': (0, 35, 0),
})

SLEEP = merge(LIE, {
    'cogr': (6, 0, 0), 'b:body_1': (0, 8, 0), 'b:body_2': (-3, 12, 0),
    'b:neck': (-50, 20, 0), 'b:head': (-10, 15, 10),
    'b:ear_left': (25, 0, 0), 'b:ear_right': (25, 0, 0),
    'b:tail_1': (58, 0, 0), 'b:tail_2': (-52, 50, 0), 'b:tail_3': (-4, 55, 0), 'b:tail_4': (0, 50, 0),
})


def breathe(P, t, period=60, amp=1.2):
    s = sin(TAU * t / period)
    return add(P, {'b:body_1': (amp * s, 0, 0), 'b:body_2': (-0.5 * amp * s, 0, 0), 'cog': (0, 0.0012 * s)})


def tail_swish(P, t, period, amps=(0, 4, 8, 12), lag=0.7):
    d = {}
    for i, A in enumerate(amps):
        if A:
            d[f'b:tail_{i+1}'] = (0, A * sin(TAU * t / period - i * lag), 0)
    return add(P, d)


# ---------- clips ----------
def idle():
    N = 120
    look = keyed([
        (0, {}), (25, {}),
        (38, {'b:head': (4, 22, 0), 'b:neck': (0, 10, 0)}), (55, {'b:head': (4, 22, 0), 'b:neck': (0, 10, 0)}),
        (70, {'b:head': (-2, -18, -5), 'b:neck': (0, -8, 0)}), (88, {'b:head': (-2, -18, -5), 'b:neck': (0, -8, 0)}),
        (104, {}), (120, {}),
    ])
    ear = keyed([(0, {}), (92, {}), (95, {'b:ear_right': (25, 0, 0)}), (99, {}), (120, {})])

    def fn(t):
        P = add(STAND, look(t))
        P = add(P, ear(t))
        P = breathe(P, t)
        return tail_swish(P, t, 120, (0, 5, 10, 14))
    return N, fn, True


def walk():
    N = 40
    S = 0.13
    duty = 0.62
    phase = {'BL': 0.0, 'FL': 0.25, 'BR': 0.5, 'FR': 0.75}
    center = {'FL': 0.0, 'FR': 0.0, 'BL': 0.02, 'BR': 0.02}
    lift = {'FL': 0.028, 'FR': 0.028, 'BL': 0.022, 'BR': 0.022}
    mflex = {'FL': -40, 'FR': -40, 'BL': -25, 'BR': -25}

    def foot(f, t):
        ph = (t / N + phase[f]) % 1.0
        if ph < duty:
            u = ph / duty
            return (center[f] + S / 2 - S * u, 0, 0, 0)
        u = (ph - duty) / (1 - duty)
        sm = u * u * (3 - 2 * u)
        bump = sin(math.pi * u)
        return (center[f] - S / 2 + S * sm, lift[f] * bump, mflex[f] * bump, -40 * bump)

    def fn(t):
        w = TAU * t / N
        P = merge(STAND, {
            'cog': (0, -0.012 + 0.003 * cos(2 * w)),
            'cogr': (1.2 * sin(2 * w), 0, 2.0 * sin(w)),
            'b:body_1': (0, 3 * sin(w), 0), 'b:body_2': (0, -3 * sin(w), 0),
            'b:neck': (-8, 0, 0), 'b:head': (6 + 2 * sin(2 * w + 1), 0, -2.0 * sin(w)),
            'b:tail_1': (-25, 0, 0), 'b:tail_2': (-15, 6 * sin(w - 0.5), 0),
            'b:tail_3': (15, 10 * sin(w - 1.0), 0), 'b:tail_4': (30, 14 * sin(w - 1.5), 0),
        })
        for f in phase:
            P['f:' + f] = foot(f, t)
        return P
    return N, fn, True


def sit_down():
    mid = merge(SIT, {'cog': (-0.035, -0.115), 'cogr': (22, 0, 0), 'b:head': (-30, 0, 0),
                      'b:tail_2': (-25, 0, 0), 'b:tail_3': (-10, 20, 0), 'b:tail_4': (-5, 20, 0)})
    k = keyed([(0, STAND), (14, mid), (30, SIT)])

    def fn(t):  # hind paws step into place (lift, move, plant) instead of skating
        P = k(t)
        P['f:BL'] = step(t, 6, 14, (0, 0), (0.095, 34), 0.035)
        P['f:BR'] = step(t, 11, 19, (0, 0), (0.095, 34), 0.035)
        u = min(1.0, max(0.0, (t - 12) / 14)); u = u * u * (3 - 2 * u)
        for f_ in ('f:BL', 'f:BR'):
            v = P[f_]; P[f_] = (v[0], v[1] + 0.008 * u, v[2], v[3] + 12 * u)
        return P
    return 30, fn, False


def sit_idle():
    N = 120
    look = keyed([(0, {}), (30, {}), (42, {'b:head': (0, 25, 0)}), (60, {'b:head': (0, 25, 0)}),
                  (72, {'b:head': (6, -10, 6)}), (95, {'b:head': (6, -10, 6)}), (110, {}), (120, {})])

    def fn(t):
        P = add(SIT, look(t))
        P = breathe(P, t)
        tip = 12 * max(0, sin(TAU * t / 40)) ** 2
        return add(P, {'b:tail_4': (0, tip, 0), 'b:tail_3': (0, 0.4 * tip, 0)})
    return N, fn, True


def sit_to_stand():
    mid = merge(STAND, {'cog': (-0.02, -0.04), 'cogr': (12, 0, 0), 'b:head': (-12, 0, 0),
                        'fs:FL': 0.5, 'fs:FR': 0.5})
    k = keyed([(0, SIT), (12, mid), (24, STAND)])

    def fn(t):
        P = k(t)
        u = 1 - min(1.0, max(0.0, t / 8)); u = u * u * (3 - 2 * u)
        P['f:BL'] = step(t, 8, 15, (0.095, 34), (0, 0), 0.022)
        P['f:BR'] = step(t, 12, 19, (0.095, 34), (0, 0), 0.022)
        for f_ in ('f:BL', 'f:BR'):
            v = P[f_]; P[f_] = (v[0], v[1] + 0.008 * u, v[2], v[3] + 12 * u)
        return P
    return 24, fn, False


def lie_down():
    mid = merge(SIT, {'cog': (-0.03, -0.135), 'cogr': (22, 0, 0), 'b:head': (-35, 0, 0),
                      'f:FL': (0.07, 0.02, 20, 0), 'f:FR': (0.03, 0, 10, 0)})
    mid2 = merge(LIE, {'cogr': (16, 0, 0), 'f:FR': (0.06, 0.02, 40, 0)})
    return 36, keyed([(0, SIT), (12, mid), (24, mid2), (36, LIE)]), False


def lie_idle():
    N = 120

    def fn(t):
        P = breathe(LIE, t, 60, 1.5)
        flick = 15 * max(0, sin(TAU * t / 60)) ** 3
        P = add(P, {'b:tail_4': (-flick, 0, 0), 'b:tail_3': (-0.4 * flick, 0, 0)})
        look = 10 * sin(TAU * t / 120)
        return add(P, {'b:head': (0, look, 0)})
    return N, fn, True


def lie_to_sit():
    N, fn, _ = lie_down()
    return N, (lambda t: fn(N - t)), False


def sleep():
    N = 144

    def fn(t):
        P = breathe(SLEEP, t, 72, 2.2)
        return add(P, {'b:tail_4': (0, 4 * sin(TAU * t / 144), 0)})
    return N, fn, True


def jump():
    crouch = merge(STAND, {'cog': (-0.01, -0.05), 'cogr': (-4, 0, 0), 'b:neck': (-8, 0, 0), 'b:head': (18, 0, 0),
                           'b:tail_1': (35, 0, 0), 'b:tail_2': (0, 0, 0), 'b:tail_3': (0, 0, 0), 'b:tail_4': (-10, 0, 0)})
    wig_l = merge(crouch, {'cogr': (-4, 0, 4)})
    wig_r = merge(crouch, {'cogr': (-4, 0, -4)})
    launch = merge(STAND, {'cog': (0.01, 0.015), 'cogr': (20, 0, 0), 'b:neck': (10, 0, 0), 'b:head': (-15, 0, 0),
                           'f:FL': (0.0, 0.11, -70, -40), 'f:FR': (0.0, 0.10, -70, -40),
                           'b:tail_1': (-5, 0, 0), 'b:tail_2': (-10, 0, 0), 'b:tail_3': (0, 0, 0), 'b:tail_4': (0, 0, 0)})
    peak = merge(STAND, {'root': (0, 0.2), 'cogr': (14, 0, 0), 'b:body_1': (-4, 0, 0), 'b:neck': (10, 0, 0),
                         'b:head': (-12, 0, 0),
                         'f:FL': (0.07, 0.31, -20, -20), 'f:FR': (0.06, 0.30, -20, -20),
                         'f:BL': (-0.07, 0.17, -40, -30), 'f:BR': (-0.07, 0.17, -40, -30),
                         'b:tail_1': (5, 0, 0), 'b:tail_2': (-5, 0, 0), 'b:tail_3': (-5, 0, 0), 'b:tail_4': (-5, 0, 0)})
    fall = merge(STAND, {'root': (0, 0.12), 'cogr': (-14, 0, 0), 'b:neck': (8, 0, 0), 'b:head': (8, 0, 0),
                         'f:FL': (0.05, 0.10, 0, 0), 'f:FR': (0.04, 0.10, 0, 0),
                         'f:BL': (0.03, 0.17, -20, -20), 'f:BR': (0.03, 0.17, -20, -20),
                         'b:tail_1': (-10, 0, 0), 'b:tail_2': (-10, 0, 0), 'b:tail_3': (-10, 0, 0), 'b:tail_4': (-10, 0, 0)})
    touch = merge(STAND, {'root': (0, 0.035), 'cogr': (-16, 0, 0), 'b:head': (14, 0, 0),
                          'f:FL': (0.04, 0, 0, 0), 'f:FR': (0.04, 0, 0, 0),
                          'f:BL': (0.02, 0.07, -10, -10), 'f:BR': (0.02, 0.07, -10, -10),
                          'b:tail_1': (-15, 0, 0), 'b:tail_2': (-15, 0, 0), 'b:tail_3': (-5, 0, 0), 'b:tail_4': (5, 0, 0)})
    absorb = merge(STAND, {'cog': (0.01, -0.045), 'cogr': (-6, 0, 0), 'b:head': (8, 0, 0),
                           'f:FL': (0.02, 0, 0, 0), 'f:FR': (0.02, 0, 0, 0)})
    rec = merge(STAND, {'cog': (0, -0.01)})
    return 60, keyed([(0, STAND), (10, crouch), (14, wig_l), (18, wig_r), (22, crouch), (26, launch),
                      (32, peak), (38, fall), (42, touch), (46, absorb), (52, rec), (60, STAND)]), False


def stretch():
    bow = merge(STAND, {'cog': (-0.03, -0.005), 'cogr': (-22, 0, 0), 'b:body_1': (-6, 0, 0), 'b:body_2': (10, 0, 0),
                        'b:neck': (30, 0, 0), 'b:head': (10, 0, 0),
                        'b:scapula_left': (-10, 0, 0), 'b:scapula_right': (-10, 0, 0),
                        'f:FL': (0.08, 0.004, 55, 32), 'f:FR': (0.075, 0.004, 55, 32),
                        'b:tail_1': (-18, 0, 0), 'b:tail_2': (-18, 0, 0), 'b:tail_3': (12, 0, 0), 'b:tail_4': (35, 0, 0),
                        'b:ear_left': (15, 0, 0), 'b:ear_right': (15, 0, 0)})
    bow2 = merge(bow, {'cog': (-0.045, -0.005), 'b:head': (16, 0, 0)})
    fwd = merge(STAND, {'cog': (0.035, -0.018), 'cogr': (2, 0, 0), 'b:neck': (5, 0, 0), 'b:head': (-4, 0, 0),
                        'f:FL': (0.04, 0, 0, 0), 'f:FR': (0.04, 0, 0, 0),
                        'f:BL': (-0.10, 0.025, -30, 10), 'f:BR': (0.01, 0, 0, 0),
                        'b:tail_1': (20, 0, 0), 'b:tail_2': (-5, 0, 0)})
    fwd2 = merge(fwd, {'f:BL': (-0.11, 0.03, -35, 10)})
    return 108, keyed([(0, STAND), (22, bow), (40, bow2), (56, STAND), (72, fwd), (86, fwd2), (108, STAND)]), False


def arch():
    A = merge(STAND, {'cog': (0, 0.0), 'cogr': (-30, 0, 0),
                      'b:pelvis': (38, 0, 0), 'b:body_1': (-6, 0, 0), 'b:body_2': (-30, 0, 0),
                      'b:neck': (-14, 0, 0), 'b:head': (26, 0, 0),
                      'b:ear_left': (70, 0, 0), 'b:ear_right': (70, 0, 0),
                      'b:tail_1': (-85, 0, 0), 'b:tail_2': (5, 0, 0), 'b:tail_3': (15, 0, 0), 'b:tail_4': (25, 0, 0)})
    A2 = merge(A, {'b:pelvis': (42, 0, 0), 'b:body_2': (-34, 0, 0), 'b:head': (30, 0, 0)})
    return 72, keyed([(0, STAND), (10, A), (24, A2), (36, A), (48, A2), (60, A), (72, STAND)]), False


def groom():
    up = merge(SIT, {'fs:FR': 1, 'f:FR': (0.05, 0.235, -125, -40), 'b:head': (-58, -14, -10), 'b:neck': (10, -6, 0),
                     'b:scapula_right': (25, 0, 0)})
    lick_a = merge(up, {'b:head': (-64, -16, -10)})
    lick_b = merge(up, {'b:head': (-54, -13, -10)})
    wipe = merge(up, {'f:FR': (0.05, 0.27, -140, -40), 'b:head': (-66, -26, -22)})
    keys = [(0, SIT), (14, up)]
    f = 14
    for i in range(5):
        keys += [(f + 4, lick_a), (f + 8, lick_b)]
        f += 8
    keys += [(f + 8, wipe), (f + 14, up), (f + 22, wipe), (f + 30, up), (f + 54, SIT)]
    return f + 54, keyed(keys), False



def P(*a, **k):
    return merge(*a, k)


# loaf: humerus back-down, forearm flat under the chest, paws folded back under it (hidden)
FRONT_LOAF = (-156, 0, 178, 178)
LOAF = merge(LIE, {'cog': (-0.02, -0.145), 'cogr': (4, 0, 0), 'b:neck': (10, 0, 0), 'b:head': (-15, 0, 0),
                   'fa:FL': FRONT_LOAF, 'fa:FR': FRONT_LOAF, 'fw:FL': 1, 'fw:FR': 1,
                   'fa:BL': (-2, -135, 2, 5), 'fa:BR': (-2, -135, 2, 5)})

_FK = {'fk:FL': 1, 'fk:FR': 1, 'fk:BL': 1, 'fk:BR': 1}
CURL = merge(_FK, {
    'cog': (0, -0.165), 'cogr': (0, 0, 78),
    'b:pelvis': (-14, 0, 0), 'b:body_1': (-34, 0, 0), 'b:body_2': (-40, 0, 0), 'b:neck': (-58, 0, 0), 'b:head': (-30, 0, 10),
    'b:leg_front_left_1': (60, 0, 0), 'b:leg_front_left_2': (-110, 0, 0), 'b:leg_front_left_3': (30, 0, 0),
    'b:leg_front_right_1': (70, 0, 0), 'b:leg_front_right_2': (-120, 0, 0), 'b:leg_front_right_3': (30, 0, 0),
    'b:leg_back_left_1': (70, 0, 0), 'b:leg_back_left_2': (-90, 0, 0), 'b:leg_back_left_3': (40, 0, 0),
    'b:leg_back_right_1': (75, 0, 0), 'b:leg_back_right_2': (-95, 0, 0), 'b:leg_back_right_3': (40, 0, 0),
    'ears': (25, 10), 'tail': (20, 160, 0, 0),
})

# curled 'croissant': lying on the belly, legs folded under (hidden), spine and neck bent round,
# chin resting near the hind paws and the tail wrapped round the front
CURL = merge(LOAF, {
    'cog': (0, -0.15), 'cogr': (0, 10, 0), 'fy:BL': 55, 'fy:BR': 55,
    'fa:FL': (-170, -4, 178, 178), 'fa:FR': (-170, -4, 178, 178),
    'fa:BL': (-8, -140, -5, 10), 'fa:BR': (-8, -140, -5, 10),
    'b:pelvis': (0, 4, 0), 'b:body_1': (-3, 42, 4), 'b:body_2': (-3, 40, 4),
    'b:neck': (-22, 55, 0), 'b:head': (-12, 45, -10),
    'ears': (25, 10),
    'b:tail_1': (30, -95, 0), 'b:tail_2': (-8, -15, 0), 'b:tail_3': (-6, -20, 0), 'b:tail_4': (-6, -25, 0),
})

SIDE = merge(_FK, {
    'cog': (0, -0.168), 'cogr': (0, 0, 84),
    'b:neck': (-25, 0, 0), 'b:head': (-5, 0, 0),
    'b:leg_front_left_1': (35, 0, 0), 'b:leg_front_left_2': (-20, 0, 0), 'b:leg_front_left_3': (20, 0, 0),
    'b:leg_front_right_1': (50, 0, 0), 'b:leg_front_right_2': (-35, 0, 0), 'b:leg_front_right_3': (25, 0, 0),
    'b:leg_back_left_1': (-15, 0, 0), 'b:leg_back_left_2': (-10, 0, 0), 'b:leg_back_left_3': (20, 0, 0),
    'b:leg_back_right_1': (5, 0, 0), 'b:leg_back_right_2': (-20, 0, 0), 'b:leg_back_right_3': (25, 0, 0),
    'ears': (15, 0), 'tail': (10, 30, 0, 0),
})


def sleep_loop(base, period=96, amp=2.4):
    def mk():
        N = period * 2

        def fn(t):
            s_ = sin(TAU * t / period)
            Pd = add(base, {'b:body_1': (amp * s_, 0, 0), 'b:body_2': (-0.5 * amp * s_, 0, 0)})
            return add(Pd, {'b:tail_4': (0, 5 * sin(TAU * t / N), 0)})
        return N, fn, True
    return mk


def play():
    """stalk, butt-wiggle, pounce (in place: the front paws land ahead), bat twice, step back. No sliding."""
    crouch = P(STAND, cog=(-0.015, -0.07), cogr=(-3, 0, 0), **{'b:neck': (-14, 0, 0), 'b:head': (16, 0, 0),
               'f:FL': (0.02, 0, 0, 8), 'f:FR': (0.02, 0, 0, 8)}, tail=(10, -10, 0, 20), ears=(-5, -5))
    wl = P(crouch, cogr=(-3, 0, 6), tail=(10, -10, 25, 30))
    wr = P(crouch, cogr=(-3, 0, -6), tail=(10, -10, -25, -30))
    leap = P(STAND, root=(0.0, 0.06), cog=(0.03, 0.0), cogr=(8, 0, 0), **{
             'f:FL': (0.10, 0.10, -40, -30), 'f:FR': (0.09, 0.09, -40, -30),
             'f:BL': (-0.03, 0.04, -30, -20), 'f:BR': (-0.03, 0.04, -30, -20)}, tail=(0, -10, 0, 0))
    land = P(STAND, cog=(0.035, -0.05), cogr=(-8, 0, 0), **{'f:FL': (0.075, 0, 0, 8), 'f:FR': (0.07, 0, 0, 8),
             'b:neck': (-12, 0, 0), 'b:head': (16, 0, 0)}, tail=(20, -20, 0, 30))
    bat1 = P(land, **{'f:FR': (0.13, 0.05, -90, -20), 'b:head': (12, -8, 0), 'b:body_2': (0, 0, -4)})
    bat1b = P(land, **{'f:FR': (0.11, 0.005, -20, 8)})
    bat2 = P(land, **{'f:FL': (0.13, 0.06, -90, -20), 'b:head': (12, 8, 0), 'b:body_2': (0, 0, 4)})
    bat2b = P(land, **{'f:FL': (0.11, 0.005, -20, 8)})
    settle = P(land, **{'f:FL': (0.11, 0.0, 0, 8), 'f:FR': (0.11, 0.0, 0, 8)})
    stand_fwd = P(STAND, cog=(0.02, 0), **{'f:FL': (0.11, 0, 0, 0), 'f:FR': (0.11, 0, 0, 0)})
    k = keyed([(0, STAND), (12, crouch), (18, wl), (24, wr), (30, wl), (36, wr), (42, crouch), (48, leap),
               (56, land), (66, bat1), (72, bat1b), (82, bat2), (88, bat2b), (98, settle), (108, stand_fwd),
               (140, P(STAND))])

    def fn(t):
        P_ = k(t)
        if t >= 108:  # walk the front paws back under the shoulders, one at a time
            P_['f:FL'] = step(t, 110, 120, (0.11, 0), (0.0, 0), 0.025)
            P_['f:FR'] = step(t, 118, 128, (0.11, 0), (0.0, 0), 0.025)
        return P_
    return 140, fn, False


def fall():
    legs = {'fk:FL': 1, 'fk:FR': 1, 'fk:BL': 1, 'fk:BR': 1,
            'b:leg_front_left_1': (40, 0, 0), 'b:leg_front_right_1': (40, 0, 0),
            'b:leg_front_left_2': (-60, 0, 0), 'b:leg_front_right_2': (-60, 0, 0),
            'b:leg_back_left_1': (-20, 0, 0), 'b:leg_back_right_1': (-20, 0, 0),
            'b:leg_back_left_2': (30, 0, 0), 'b:leg_back_right_2': (30, 0, 0)}
    a = P(STAND, root=(0, 0.55), cogr=(0, 0, 175), **legs, tail=(-20, 40, 0, 0), ears=(30, 0))
    b = P(a, root=(0, 0.47), cogr=(0, 0, 150), **{'b:body_2': (0, 0, -70), 'b:neck': (0, 0, -40), 'b:head': (10, 0, -20)})
    c = P(a, root=(0, 0.34), cogr=(0, 0, 80), **{'b:body_2': (0, 0, -60), 'b:body_1': (0, 0, -20), 'b:head': (10, 0, -10)},
          tail=(-40, 30, 20, 0))
    d = P(STAND, root=(0, 0.17), cogr=(-8, 0, 10), **{'f:FL': (0.05, 0.12, -10, -10), 'f:FR': (0.05, 0.12, -10, -10),
          'f:BL': (-0.02, 0.16, -20, -20), 'f:BR': (-0.02, 0.16, -20, -20)}, tail=(-30, 20, 0, 0), ears=(20, 0))
    e = P(STAND, root=(0, 0.03), cogr=(-14, 0, 0), **{'f:FL': (0.05, 0, 0, 0), 'f:FR': (0.05, 0, 0, 0),
          'f:BL': (0.0, 0.06, -10, -10), 'f:BR': (0.0, 0.06, -10, -10)}, tail=(-30, 10, 0, 0))
    g = P(STAND, cog=(0.01, -0.06), cogr=(-6, 0, 0), **{'f:FL': (0.03, 0, 0, 0), 'f:FR': (0.03, 0, 0, 0)}, tail=(10, -20, 0, 0))
    return 60, keyed([(0, a), (8, b), (16, c), (24, d), (30, e), (36, g), (48, P(STAND, cog=(0, -0.01))), (60, STAND)]), False


def reach():
    """rear up on the whole hind feet (hocks down), both paws up, alternate swats, come back down"""
    HR = (-55, -140, 0, 2)                       # hind: crouched, hock on the floor, foot flat
    UP_L, UP_R = (52, 66, 40, 12), (48, 62, 36, 8)      # both paws raised, softly curled
    SW = (74, 84, 70, 56)                       # paw stretched up
    HOLD = (8, 70, 18, -12)                       # other paw tucked to the chest
    crouch = P(STAND, cog=(-0.02, -0.05), cogr=(5, 0, 0), **{'b:head': (14, 0, 0)}, tail=(15, -45, 0, 0))
    lift = P(crouch, cog=(-0.045, -0.04), cogr=(24, 0, 0), **{
             'fw:FL': 1, 'fw:FR': 1, 'fa:FL': (-62, -42, -82, -80), 'fa:FR': (-66, -46, -86, -84),
             'fw:BL': 0.6, 'fw:BR': 0.6, 'fa:BL': HR, 'fa:BR': HR, 'b:head': (6, 0, 0)}, tail=(25, -40, 0, 0))
    rise = P(STAND, cog=(-0.078, -0.072), cogr=(27, 0, 0), **{
             'fw:FL': 1, 'fw:FR': 1, 'fa:FL': UP_L, 'fa:FR': UP_R,
             'fw:BL': 1, 'fw:BR': 1, 'fa:BL': HR, 'fa:BR': HR,
             'b:body_1': (2, 0, 0), 'b:body_2': (5, 0, 0), 'b:neck': (-8, 0, 0), 'b:head': (6, 0, 0),
             'b:scapula_left': (20, 0, 0), 'b:scapula_right': (20, 0, 0), 'ears': (-6, 0)}, tail=(30, -60, 0, 0))
    swat_l = P(rise, cogr=(31, 0, 0), **{'fa:FL': SW, 'fa:FR': HOLD, 'b:scapula_left': (30, 0, 0),
               'b:scapula_right': (10, 0, 0), 'b:head': (20, 6, 0), 'b:body_2': (8, 4, 0)})
    swat_r = P(rise, cogr=(31, 0, 0), **{'fa:FR': SW, 'fa:FL': HOLD, 'b:scapula_right': (30, 0, 0),
               'b:scapula_left': (10, 0, 0), 'b:head': (20, -6, 0), 'b:body_2': (8, -4, 0)})
    lower = P(rise, cog=(-0.05, -0.04), cogr=(20, 0, 0), **{
              'fa:FL': (-66, -58, -92, -86), 'fa:FR': (-68, -60, -94, -88), 'fw:BL': 0.5, 'fw:BR': 0.5,
              'fw:FL': 0.5, 'fw:FR': 0.5, 'f:FL': (0.06, 0.05, -30, -10), 'f:FR': (0.05, 0.06, -30, -10),
              'b:scapula_left': (0, 0, 0), 'b:scapula_right': (0, 0, 0), 'b:body_2': (0, 0, 0),
              'b:neck': (-6, 0, 0), 'b:head': (8, 0, 0)}, tail=(20, -30, 0, 0))
    down = P(STAND, cog=(0, -0.03), cogr=(-4, 0, 0), **{'f:FL': (0.03, 0, 0, 0), 'f:FR': (0.03, 0, 0, 0)})
    return 96, keyed([(0, STAND), (10, crouch), (17, lift), (28, rise), (34, swat_l), (44, rise), (50, swat_r),
                      (58, rise), (64, swat_l), (72, lower), (80, down), (96, STAND)]), False


CLIPS = {
    'Idle': idle, 'Walk': walk, 'Sit_Down': sit_down, 'Sit_Idle': sit_idle, 'Sit_To_Stand': sit_to_stand,
    'Lie_Down': lie_down, 'Lie_Idle': lie_idle, 'Lie_To_Sit': lie_to_sit, 'Sleep': sleep,
    'Jump': jump, 'Stretch': stretch, 'Arch': arch, 'Groom': groom,
    'Play': play, 'Fall': fall, 'Reach': reach,
    'Loaf': sleep_loop(LOAF, 96, 1.8), 'Sleep_Curl': sleep_loop(CURL, 96, 2.2), 'Sleep_Side': sleep_loop(SIDE, 100, 2.4),
}
