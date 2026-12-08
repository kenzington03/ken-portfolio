import bpy, math
from mathutils import Matrix, Vector

D = math.radians
FEET = {'FL': 'front_left', 'FR': 'front_right', 'BL': 'back_left', 'BR': 'back_right'}


def dlen(k):
    if k.startswith(('fs:', 'fk:', 'fw:', 'fy:')):
        return 1
    if k.startswith('fa:'):
        return 4
    if k == 'tail':
        return 4
    if k == 'ears':
        return 2
    if k.startswith('f:'):
        return 4
    if k in ('root', 'cog'):
        return 2
    return 3


def norm(v):
    return tuple(float(x) for x in v) if isinstance(v, (tuple, list)) else (float(v),)


def merge(*ds):
    out = {}
    for d in ds:
        for k, v in d.items():
            out[k] = norm(v)
    return out


def add(a, b):
    out = dict(a)
    for k, v in b.items():
        v = norm(v)
        base = out.get(k, (0.0,) * len(v))
        out[k] = tuple(x + y for x, y in zip(base, v))
    return out


def keyed(keys, loop=False):
    """keys: [(frame, posedict)]. Cubic Hermite (Catmull-Rom tangents), eased ends."""
    keys = [(f, merge(p)) for f, p in keys]
    allk = set().union(*[p.keys() for _, p in keys])
    for _, p in keys:
        for k in allk:
            if k not in p:
                p[k] = (0.0,) * dlen(k)
    T = [f for f, _ in keys]
    n = len(keys)

    def tang(i, k):
        if i in (0, n - 1):
            if not loop:
                return (0.0,) * len(keys[i][1][k])
            p0, p1 = keys[n - 2][1][k], keys[1][1][k]
            dt = (T[n - 1] - T[n - 2]) + (T[1] - T[0])
        else:
            p0, p1 = keys[i - 1][1][k], keys[i + 1][1][k]
            dt = T[i + 1] - T[i - 1]
        if keys[i][1].get('_hold', (0,))[0]:
            return (0.0,) * len(p0)
        return tuple((b - a) / dt for a, b in zip(p0, p1))

    def f(t):
        if t <= T[0]:
            return dict(keys[0][1])
        if t >= T[-1]:
            return dict(keys[-1][1])
        i = max(j for j in range(n - 1) if T[j] <= t)
        t0, t1 = T[i], T[i + 1]
        h = t1 - t0
        s = (t - t0) / h
        h00 = 2 * s**3 - 3 * s**2 + 1
        h10 = s**3 - 2 * s**2 + s
        h01 = -2 * s**3 + 3 * s**2
        h11 = s**3 - s**2
        out = {}
        for k in allk:
            a = keys[i][1][k]
            b = keys[i + 1][1][k]
            ma = tang(i, k)
            mb = tang(i + 1, k)
            out[k] = tuple(h00 * x + h10 * h * u + h01 * y + h11 * h * w
                           for x, y, u, w in zip(a, b, ma, mb))
        return out
    return f


def expand(P):
    """macros: 'tail'=(base pitch, curl pitch, base yaw, curl yaw) over tail_1..4 ; 'ears'=(pitch back, yaw out)"""
    if 'tail' not in P and 'ears' not in P:
        return P
    P = dict(P)
    if 'tail' in P:
        bp, cp, by, cy = P.pop('tail')
        for i in range(1, 5):
            k = f'b:tail_{i}'
            p0, y0, r0 = P.get(k, (0, 0, 0))
            P[k] = (p0 + (bp if i == 1 else cp / 3), y0 + (by if i == 1 else cy / 3), r0)
    if 'ears' in P:
        ep, ey = P.pop('ears')
        for n, sg in (('ear_left', 1), ('ear_right', -1)):
            p0, y0, r0 = P.get('b:' + n, (0, 0, 0))
            P['b:' + n] = (p0 + ep, y0 + ey * sg, r0)
    return P


def build_rig():
    a = bpy.data.objects['Armature']
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = a
    a.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = a.data.edit_bones
    root = eb.new('root')
    root.head = (0, 0, 0)
    root.tail = (0.12, 0, 0)
    root.use_deform = False
    hip = (eb['leg_back_left_1'].head + eb['leg_back_right_1'].head) / 2
    cog = eb.new('cog')
    cog.head = (hip.x, 0, hip.z + 0.004)
    cog.tail = (hip.x + 0.08, 0, hip.z + 0.004)
    cog.parent = root
    cog.use_deform = False
    for s in ('left', 'right'):  # shoulder blades: let the front legs reach (non-deforming)
        l1 = eb[f'leg_front_{s}_1']
        sc = eb.new(f'scapula_{s}')
        sc.head = l1.head + Vector((-0.012, 0, 0.055)); sc.tail = l1.head.copy()
        sc.parent = eb['body_2']; sc.use_deform = False
        l1.use_connect = False; l1.parent = sc
    for n in ['pelvis', 'tail_1', 'leg_back_left_1', 'leg_back_right_1']:
        eb[n].use_connect = False
        eb[n].parent = cog
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in a.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    act = bpy.data.actions.get('ArmatureAction')
    if act:
        act.name = 'Run'
        act.use_fake_user = True


class Rig:
    def __init__(s):
        s.a = bpy.data.objects['Armature']
        B = s.B = s.a.data.bones
        s.M = {b.name: b.matrix_local.to_3x3() for b in B}
        s.Mi = {n: m.inverted() for n, m in s.M.items()}
        s.rest_ball, s.rest_meta, s.rest_toe, s.limb_rest = {}, {}, {}, {}
        for f, v in FEET.items():
            b3, b4 = B[f'leg_{v}_3'], B[f'leg_{v}_4']
            s.rest_ball[f] = b3.tail_local.copy()
            d = b3.tail_local - b3.head_local
            s.rest_meta[f] = math.atan2(d.z, d.x)
            d = b4.tail_local - b4.head_local
            s.rest_toe[f] = math.atan2(d.z, d.x)
            s.limb_rest[f] = B[f'leg_{v}_1'].head_local.copy()
        d1 = B['leg_back_left_1'].tail_local - B['leg_back_left_1'].head_local
        d2 = B['leg_back_left_2'].tail_local - B['leg_back_left_2'].head_local
        s.k_rest = _wrap(math.atan2(d2.z, d2.x) - math.atan2(d1.z, d1.x))

    prevdir = {}

    def q(s, n, p=0, y=0, r=0):
        # p: CCW seen from cat's right side (-Y) => head up / leg forward / tail down
        R = (Matrix.Rotation(D(y), 3, 'Z') @ Matrix.Rotation(D(p), 3, Vector((0, -1, 0)))
             @ Matrix.Rotation(D(r), 3, 'X'))
        return (s.Mi[n] @ R @ s.M[n]).to_quaternion()

    def apply(s, P):
        pbs = s.a.pose.bones
        s.targets = {}
        P = expand(P)
        for pb in pbs:
            pb.location = (0, 0, 0)
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.scale = (1, 1, 1)
        rx, rz = P.get('root', (0, 0))
        pbs['root'].location = s.Mi['root'] @ Vector((rx, 0, rz))
        cx, cz = P.get('cog', (0, 0))
        pbs['cog'].location = s.Mi['cog'] @ Vector((cx, 0, cz))
        pbs['cog'].rotation_quaternion = s.q('cog', *P.get('cogr', (0, 0, 0)))
        for k, v in P.items():
            if k.startswith('b:'):
                pbs[k[2:]].rotation_quaternion = s.q(k[2:], *v)
        bpy.context.view_layer.update()
        for f in FEET:
            wfk = min(1.0, max(0.0, P.get('fk:' + f, (0,))[0]))
            if wfk >= 0.999:
                continue
            names = [f'leg_{FEET[f]}_{i}' for i in (1, 2, 3, 4)]
            fkq = [pbs[n].rotation_quaternion.copy() for n in names]
            dx, dz, dm, dt = P.get('f:' + f, (0, 0, 0, 0))
            w = P.get('fs:' + f, (0,))[0]
            limb = pbs[names[0]].head
            xa = s.rest_ball[f].x + rx + dx
            xs = limb.x + (s.rest_ball[f].x - s.limb_rest[f].x) + dx
            ball = Vector(((1 - w) * xa + w * xs, 0, max(s.rest_ball[f].z + dz, 0.005)))
            s.solve(f, ball, s.rest_meta[f] + D(dm), s.rest_toe[f] + D(dt))
            s.targets[f] = ball
            if wfk > 0.001:  # smooth hand-off between solved leg and hand-posed leg (no pops)
                for n, qf in zip(names, fkq):
                    pbs[n].rotation_quaternion = pbs[n].rotation_quaternion.slerp(qf, wfk)
        for f in FEET:  # 'fa:' = absolute side-view bone angles (deg, atan2(z,x)), blended by 'fw:'
            w = min(1.0, max(0.0, P.get('fw:' + f, (0,))[0]))
            if w <= 0.001 or 'fa:' + f not in P:
                continue
            names = [f'leg_{FEET[f]}_{i}' for i in (1, 2, 3, 4)]
            base = [pbs[n].rotation_quaternion.copy() for n in names]
            qa = s.angles(names, [D(x) for x in P['fa:' + f]])
            for n, q0, q1 in zip(names, base, qa):
                if q0.dot(q1) < 0: q1 = -q1
                pbs[n].rotation_quaternion = q0.slerp(q1, w)
        for f in FEET:  # 'fy:' = swing the whole leg sideways (yaw at hip/shoulder), deg
            y = P.get('fy:' + f, (0,))[0]
            if abs(y) > 0.01:
                n = f'leg_{FEET[f]}_1'
                pbs[n].rotation_quaternion = s.q(n, 0, y, 0) @ pbs[n].rotation_quaternion

    def angles(s, names, angs):
        pbs, B = s.a.pose.bones, s.B
        par = pbs[names[0]].parent
        cur_pose = par.matrix.copy()
        cur_rest = par.bone.matrix_local.copy()
        # floor-relative side plane that follows the body's heading (yaw-invariant)
        fw = (cur_pose @ cur_rest.inverted()).to_3x3() @ Vector((1, 0, 0))
        fw.z = 0
        fw = fw.normalized() if fw.length > 1e-6 else Vector((1, 0, 0))
        out = []
        for n, ang in zip(names, angs):
            rest = B[n].matrix_local
            Mz = cur_pose @ cur_rest.inverted() @ rest
            dv = Mz.col[1]
            p = math.degrees(ang - math.atan2(dv.z, dv.x * fw.x + dv.y * fw.y))
            p = (p + 180) % 360 - 180
            qq = s.q(n, p)
            out.append(qq)
            cur_pose = Mz @ qq.to_matrix().to_4x4()
            cur_rest = rest
        return out

    # anatomical ranges (degrees, signed bend between consecutive leg bones, side view)
    LIMITS = {'front': {'elbow': (-2, 150), 'wrist': (-120, 75), 'toe': (-90, 150)},
              'back': {'knee': (-150, 4), 'hock': (8, 178), 'toe': (-30, 110)}}

    def solve(s, f, ball, meta, toe):
        v = FEET[f]
        front = v.startswith('front')
        names = [f'leg_{v}_{i}' for i in (1, 2, 3, 4)]
        sign = -1 if front else 1
        pbs, B = s.a.pose.bones, s.B
        par = pbs[names[0]].parent
        cur_pose = par.matrix.copy()
        cur_rest = par.bone.matrix_local.copy()
        hip = (cur_pose @ cur_rest.inverted() @ B[names[0]].matrix_local).translation
        L = [B[n].length for n in names]
        reach = L[0] + L[1] - 1e-4

        def dist(a):
            jx = ball.x - L[2] * math.cos(a); jz = ball.z - L[2] * math.sin(a)
            return math.hypot(jx - hip.x, jz - hip.z)

        def legs(a):
            jx = ball.x - L[2] * math.cos(a); jz = ball.z - L[2] * math.sin(a)
            d = min(max(math.hypot(jx - hip.x, jz - hip.z), abs(L[0] - L[1]) + 1e-4), reach)
            base = math.atan2(jz - hip.z, jx - hip.x)
            A = math.acos(max(-1, min(1, (L[0]**2 + d * d - L[1]**2) / (2 * L[0] * d))))
            a0 = base + sign * A
            kx = hip.x + L[0] * math.cos(a0); kz = hip.z + L[0] * math.sin(a0)
            return a0, math.atan2(jz - kz, jx - kx)

        def wrap(x):
            return (x + math.pi) % (2 * math.pi) - math.pi

        a = meta
        if dist(a) > reach:  # smallest continuous wrist/heel lift that makes the target reachable
            lo, hi = a, a - D(70)
            if dist(hi) <= reach:
                for _ in range(30):
                    mid = (lo + hi) / 2
                    if dist(mid) <= reach: hi = mid
                    else: lo = mid
                a = hi
            else:
                a = hi
        lim = s.LIMITS['front' if front else 'back']
        jn = 'wrist' if front else 'hock'
        a0, a1 = legs(a)
        # keep the wrist / hock inside its natural range (continuous clamp, no re-solve -> no popping)
        def rel_in(x, lo, hi):  # unwrap around the middle of the allowed range (no +-180 flip)
            mid = (lo + hi) / 2
            return math.degrees(wrap(x - D(mid))) + mid
        lo, hi = lim[jn]
        rel = rel_in(a - a1, lo, hi)
        if not (lo <= rel <= hi):
            # find the nearest foot angle that keeps the wrist/hock in range with the paw still on target
            best = None
            # nearest valid angle on each side; keep last frame's side unless the other is clearly closer
            found = {}
            for sg in (1, -1):
                for k_ in range(1, 61):
                    a_try = a + sg * D(2 * k_)
                    if dist(a_try) > reach:
                        continue
                    _, a1t = legs(a_try)
                    if lo <= rel_in(a_try - a1t, lo, hi) <= hi:
                        found[sg] = (k_, a_try); break
            if found:
                pd = s.prevdir.get(f)
                if pd in found and all(found[pd][0] <= v[0] + 4 for v in found.values()):
                    sg = pd
                else:
                    sg = min(found, key=lambda g: found[g][0])
                s.prevdir[f] = sg
                best = found[sg][1]
            if best is not None:
                lo_a, hi_a = a, best          # refine the boundary for continuity
                for _ in range(14):
                    mid_ = (lo_a + hi_a) / 2
                    _, a1m = legs(mid_)
                    if lo <= rel_in(mid_ - a1m, lo, hi) <= hi and dist(mid_) <= reach: hi_a = mid_
                    else: lo_a = mid_
                a = hi_a
                a0, a1 = legs(a)
            else:
                a = a1 + D(min(max(rel, lo), hi))
        tlo, thi = lim['toe']
        rt = rel_in(toe - a, tlo, thi)
        toe = a + D(min(max(rt, tlo), thi))
        for n, ang in zip(names, [a0, a1, a, toe]):
            rest = B[n].matrix_local
            Mz = cur_pose @ cur_rest.inverted() @ rest
            dv = Mz.col[1]
            p = math.degrees(ang - math.atan2(dv.z, dv.x))
            p = (p + 180) % 360 - 180
            qq = s.q(n, p)
            pbs[n].rotation_quaternion = qq
            cur_pose = Mz @ qq.to_matrix().to_4x4()
            cur_rest = rest


def _wrap(x):
    return (x + math.pi) % (2 * math.pi) - math.pi


def _solve_hind(s, names, cur_pose, cur_rest, hip, L, ball, toe):
    """Cat hind leg: hip->knee->hock (thigh+shin) and hock->ball (metatarsus).
    Knee bend depends on how compressed the leg is: standing/walking keeps the knee nearly straight
    and folds at the hock (digitigrade spring); sitting/lying folds the knee so the thigh lies forward."""
    B, pbs = s.B, s.a.pose.bones
    L0, L1, L2 = L[0], L[1], L[2]
    dx, dz = ball.x - hip.x, ball.z - hip.z
    d = math.hypot(dx, dz)
    # rest knee bend and rest compression
    k_rest = s.k_rest
    Lu_rest = math.sqrt(L0 * L0 + L1 * L1 + 2 * L0 * L1 * math.cos(k_rest))
    c = d / (Lu_rest + L2)
    u = min(1.0, max(0.0, (0.86 - c) / 0.30))
    u = u * u * (3 - 2 * u)
    k = k_rest + (D(-145) - k_rest) * u            # knee folds as the leg compresses
    Lu = math.sqrt(L0 * L0 + L1 * L1 + 2 * L0 * L1 * math.cos(k))
    phi = math.atan2(L1 * math.sin(k), L0 + L1 * math.cos(k))
    dd = min(max(d, abs(Lu - L2) + 1e-4), Lu + L2 - 1e-4)
    base = math.atan2(dz, dx)
    A = math.acos(max(-1, min(1, (Lu * Lu + dd * dd - L2 * L2) / (2 * Lu * dd))))
    psi = base - A                                  # hock sits behind the hip->paw line
    hx = hip.x + Lu * math.cos(psi); hz = hip.z + Lu * math.sin(psi)
    HMIN = 0.024  # heel (hock) never sinks into the floor: rest it on the floor, paw slides forward instead
    if hz < HMIN and Lu > abs(HMIN - hip.z) and abs(ball.z - HMIN) < L2 * 0.98:
        hz2 = HMIN
        hx2 = hip.x - math.sqrt(Lu * Lu - (HMIN - hip.z) ** 2)
        if hx2 <= hx + 0.01:  # same (rear) branch as the solved heel -> continuous hand-over
            hz, hx = hz2, hx2
            psi = math.atan2(hz - hip.z, hx - hip.x)
            dzb = ball.z - hz
            ball = ball.copy(); ball.x = hx + math.sqrt(L2 * L2 - dzb * dzb)
    th = psi - phi
    a0, a1 = th, th + k
    a = math.atan2(ball.z - hz, ball.x - hx)
    s.dbg = getattr(s, 'dbg', {}); s.dbg[names[0]] = (round(c, 3), round(math.degrees(k)), round(hx, 3), round(hz, 3), round(ball.x, 3), round(ball.z, 3), round(d, 3))
    lo, hi = s.LIMITS['back']['hock']
    mid = (lo + hi) / 2
    rel = math.degrees(_wrap(a - a1 - D(mid))) + mid
    a = a1 + D(min(max(rel, lo), hi))
    tlo, thi = s.LIMITS['back']['toe']; tm = (tlo + thi) / 2
    rt = math.degrees(_wrap(toe - a - D(tm))) + tm
    toe = a + D(min(max(rt, tlo), thi))
    for n, ang in zip(names, [a0, a1, a, toe]):
        rest = B[n].matrix_local
        Mz = cur_pose @ cur_rest.inverted() @ rest
        dv = Mz.col[1]
        p = math.degrees(ang - math.atan2(dv.z, dv.x))
        p = (p + 180) % 360 - 180
        qq = s.q(n, p)
        pbs[n].rotation_quaternion = qq
        cur_pose = Mz @ qq.to_matrix().to_4x4()
        cur_rest = rest


Rig.solve_hind = _solve_hind


_BODY_IDX = None


def body_min_z(rig):
    """lowest point of the body (excluding paws/toes and tail tip) in the current pose"""
    global _BODY_IDX
    cat = bpy.data.objects['mesh_cat']
    if _BODY_IDX is None:
        gi = {g.index: g.name for g in cat.vertex_groups}
        skip = lambda n: n.endswith('_4') or n.startswith('leg_front') and n.endswith('_3')  # heels count
        idx = []
        for v in cat.data.vertices:
            if not v.groups: continue
            g = max(v.groups, key=lambda g: g.weight)
            if not skip(gi[g.group]): idx.append(v.index)
        _BODY_IDX = idx
    for m in cat.modifiers:
        if m.type == 'SUBSURF': m.show_viewport = False
    bpy.context.view_layer.update()
    me = cat.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    return min(me.vertices[i].co.z for i in _BODY_IDX)


def despike(rec, N, cyclic, thresh=30.0, w=4):
    """Turn single-frame leg snaps (solver branch switches) into a short eased transition."""
    legs = {}
    for n in rec:
        if n.startswith('leg_'):
            legs.setdefault(n.rsplit('_', 1)[0], []).append(n)
    for chain in legs.values():
        for _ in range(3):
            spikes = []
            for i in range(1, N + 1):
                ang = max(math.degrees(rec[n][i - 1][1].rotation_difference(rec[n][i][1]).angle) for n in chain)
                if ang > thresh:
                    spikes.append(i)
            if not spikes:
                break
            for i in spikes:
                a0, a1 = max(0, i - w), min(N, i + w)
                if cyclic and (a0 == 0 or a1 == N):
                    continue
                for n in chain:
                    q0, q1 = rec[n][a0][1], rec[n][a1][1]
                    for j in range(a0 + 1, a1):
                        t = (j - a0) / (a1 - a0); t = t * t * (3 - 2 * t)
                        rec[n][j] = (rec[n][j][0], q0.slerp(q1, t))


def bake(rig, name, N, fn, cyclic=False, ground=True, clearance=0.002):
    a = rig.a
    names = [b.name for b in a.data.bones]
    a.animation_data_create()
    a.animation_data.action = None
    rig.prevdir = {}
    fn0 = fn
    if ground:  # pass 1: how far does the body sink into the floor? lift the hips by that, smoothly
        lift = []
        for fr in range(N + 1):
            P = fn0(fr); rig.apply(P)
            lift.append(max(0.0, clearance - body_min_z(rig)))
        for _ in range(2):  # refine (re-solving legs can change the low point)
            for fr in range(N + 1):
                if lift[fr] <= 0: continue
                P = add(fn0(fr), {'cog': (0, lift[fr])}); rig.apply(P)
                lift[fr] += max(0.0, clearance - body_min_z(rig))
        R = 4  # smooth: running max then running mean -> no jitter, never sinks
        n = len(lift)
        def at(i): return lift[i % n] if cyclic else lift[min(max(i, 0), n - 1)]
        mx = [max(at(i + k) for k in range(-R, R + 1)) for i in range(n)]
        lift = [sum((mx[(i + k) % n] if cyclic else mx[min(max(i + k, 0), n - 1)]) for k in range(-R, R + 1)) / (2 * R + 1) for i in range(n)]
        lift = [max(l, m * 0.98) for l, m in zip(lift, mx)]
        fn = lambda fr, _l=lift: add(fn0(fr), {'cog': (0, _l[fr])}) if _l[fr] > 0 else fn0(fr)
        rig.lift = lift
    rec = {n: [] for n in names}
    prev = {}
    rig.prevdir = {}
    for fr in range(N + 1):
        rig.apply(fn(fr))
        for n in names:
            pb = a.pose.bones[n]
            q = pb.rotation_quaternion.copy()
            if n in prev and prev[n].dot(q) < 0:
                q.negate()
            prev[n] = q
            rec[n].append((pb.location.copy(), q))
    despike(rec, N, cyclic)
    old = bpy.data.actions.get(name)
    if old:
        bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    a.animation_data.action = act
    for n in names:
        for path, cnt in (('location', 3), ('rotation_quaternion', 4)):
            for i in range(cnt):
                fc = act.fcurve_ensure_for_datablock(a, f'pose.bones["{n}"].{path}', index=i, group_name=n)
                co = []
                for fr, (l, q) in enumerate(rec[n]):
                    co += [fr, (l if path == 'location' else q)[i]]
                fc.keyframe_points.add(N + 1)
                fc.keyframe_points.foreach_set('co', co)
                for kp in fc.keyframe_points:
                    kp.interpolation = 'LINEAR'
                fc.update()
    act.use_frame_range = True
    act.frame_start = 0
    act.frame_end = N
    act.use_cyclic = cyclic
    a.animation_data.action = None
    return act
