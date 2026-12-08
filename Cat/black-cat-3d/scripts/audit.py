import bpy, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
a = bpy.data.objects['Armature']; cat = bpy.data.objects['mesh_cat']
for m in cat.modifiers:
    if m.type == 'SUBSURF': m.show_viewport = False
sc = bpy.context.scene
B = a.data.bones

def side_angle(v):
    return math.degrees(math.atan2(v.z, v.x))

REST = {}
def bend(pb1, pb2):
    d1 = pb1.tail - pb1.head; d2 = pb2.tail - pb2.head
    a1 = math.atan2(d1.z, math.hypot(d1.x, d1.y) * (1 if d1.x >= 0 else -1))
    return math.degrees(math.atan2(d1.x * d2.z - d1.z * d2.x, d1.x * d2.x + d1.z * d2.z))
for s in ('left', 'right'):
    for side in ('front', 'back'):
        for i in (1, 2, 3):
            n1, n2 = f'leg_{side}_{s}_{i}', f'leg_{side}_{s}_{i+1}'
            d1 = B[n1].tail_local - B[n1].head_local; d2 = B[n2].tail_local - B[n2].head_local
            REST[(n1, n2)] = math.degrees(math.atan2(d1.x * d2.z - d1.z * d2.x, d1.x * d2.x + d1.z * d2.z))

acts = [x for x in bpy.data.actions if x.name not in ('EmptyAction',)]
if argv: acts = [x for x in acts if x.name in argv]
for act in acts:
    a.animation_data.action = act
    if a.animation_data.action_slot is None and len(act.slots): a.animation_data.action_slot = act.slots[0]
    s, e = int(act.frame_range[0]), int(act.frame_range[1])
    prev = None; first = None; issues = []
    minz = (1, None); pop = (0, None); flips = {}
    feet_hist = {}
    for f in range(s, e + 1):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        me = cat.evaluated_get(dg).data
        co = [v.co.copy() for v in me.vertices]
        z = min(c.z for c in co)
        if z < minz[0]: minz = (z, f)
        if prev:
            d = max((c - p).length for c, p in zip(co, prev))
            if d > pop[0]: pop = (d, f)
        if first is None: first = co
        prev = co
        for (n1, n2), r in REST.items():
            pb1, pb2 = a.pose.bones[n1], a.pose.bones[n2]
            d1 = pb1.tail - pb1.head; d2 = pb2.tail - pb2.head
            ang = math.degrees(math.atan2(d1.x * d2.z - d1.z * d2.x, d1.x * d2.x + d1.z * d2.z))
            # joint bent the opposite way to its rest bend by > 12 deg = hyperextension / reversed knee
            if abs(r) > 8 and ang * r < 0 and abs(ang) > 12:
                flips.setdefault(n1 + '>' + n2, []).append((f, round(ang), round(r)))
        for side in ('front', 'back'):
            for sd in ('left', 'right'):
                t = a.pose.bones[f'leg_{side}_{sd}_3'].tail
                feet_hist.setdefault(side + sd, []).append((f, t.copy()))
    seam = max((c - p).length for c, p in zip(first, prev))
    # sliding: while paw within 6mm of floor in consecutive frames, horizontal motion (minus root motion)
    slide = (0, None)
    for k, h in feet_hist.items():
        for (f0, p0), (f1, p1) in zip(h, h[1:]):
            if p0.z < 0.015 and p1.z < 0.015:
                d = math.hypot(p1.x - p0.x, p1.y - p0.y)
                if d > slide[0]: slide = (d, f1, k)
    print(f"AUD {act.name:13s} frames {s}-{e} | minZ {minz[0]*1000:6.1f}mm@{minz[1]} | maxStep {pop[0]*1000:5.1f}mm@{pop[1]} "
          f"| loopSeam {seam*1000:5.1f}mm | slide {slide[0]*1000:4.1f}mm@{slide[1:]} ")
    for k, v in flips.items():
        print(f"   FLIP {act.name} {k}: {len(v)} frames, e.g. {v[:3]}")
