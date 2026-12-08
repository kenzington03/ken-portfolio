"""Extracted RGBA frames (frames/<src>/NNN.png at srcfps, one shared camera) ->
sprite sheets + cat.json for the desktop cat.

Coordinates: the base standing cat's feet (bbox centre x, lowest y) in video pixels is the
anchor; every clip stores where that anchor falls in its own crop, so all clips line up."""
import json, sys, glob, os, math
from PIL import Image
import numpy as np

SCALE = float(os.environ.get('SCALE', '0.34'))
OUT, SPEC = sys.argv[1], json.load(open(sys.argv[2]))
ONLY = sys.argv[3:]
os.makedirs(OUT, exist_ok=True)

def load(src):
    return [np.asarray(Image.open(f).convert('RGBA')) for f in sorted(glob.glob(f'frames/{src}/*.png'))]

def clean(a):
    a = a.copy(); al = a[..., 3]; al[al < 14] = 0; return a

def bbox(a, thr=40):
    ys, xs = np.where(a[..., 3] > thr)
    return (xs.min(), ys.min(), xs.max(), ys.max()) if len(xs) else None

def lowest(a):
    ys = np.where((a[..., 3] > 60).any(axis=1))[0]
    return ys.max() if len(ys) else None

def paw_runs(a):
    m = a[..., 3] > 60
    ys = np.where(m.any(axis=1))[0]
    if not len(ys): return []
    y1 = ys.max(); band = m[max(0, y1 - 10):y1 + 1].any(axis=0)
    xs = np.where(band)[0]; runs = []; s = p = xs[0]
    for x in xs[1:]:
        if x > p + 3: runs.append((s, p)); s = x
        p = x
    runs.append((s, p))
    return [(a_ + b_) / 2 for a_, b_ in runs if b_ - a_ > 6]

base = clean(load('idle')[0]); bx0, by0, bx1, by1 = bbox(base)
AX, AY = float((bx0 + bx1) / 2), int(by1)
old = json.load(open(f'{OUT}/cat.json')) if ONLY and os.path.exists(f'{OUT}/cat.json') else None
meta = old or {'scale': SCALE, 'anchor': [AX, AY], 'baseLen': int(bx1 - bx0), 'clips': {}}
print('anchor', AX, AY, 'base length', bx1 - bx0)

def sim(m1, m2):
    a, b = m1 > 0.5, m2 > 0.5
    return (a & b).sum() / max(1, (a | b).sum())

for clip, sp in SPEC.items():
    if ONLY and clip not in ONLY: continue
    srcfps, fps = sp.get('srcfps', 24), sp.get('fps', 15)
    raw = [clean(f) for f in load(sp.get('src', clip))]
    s = int(sp.get('start', 0) * srcfps); e = int(sp.get('end', 999) * srcfps)
    raw = raw[s:e + 1]
    # resample to the output frame rate
    step = srcfps / fps
    idx = [int(round(k * step)) for k in range(int((len(raw) - 1) / step) + 1)]
    frames = [raw[i] for i in idx]
    # trim the still frames a clip often starts or ends on (keep a few for the settle)
    if sp.get('trim', True) and not sp.get('loop') and not sp.get('autoloop'):
        sm = [np.asarray(Image.fromarray(f[..., 3]).resize((278, 208)), dtype=np.float32) / 255 for f in frames]
        ch = [float(np.abs(sm[i + 1] - sm[i]).mean()) for i in range(len(sm) - 1)]
        thr = sp.get('still', 0.009)
        a = 0
        while a < len(ch) and ch[a] < thr: a += 1
        z = len(ch)
        while z > a and ch[z - 1] < thr: z -= 1
        keep_a = max(0, a - 1); keep_z = min(len(frames), z + 1 + int(fps * sp.get('settle', 0.25)))
        if sp.get('trimStart', True) is False: keep_a = 0
        frames = frames[keep_a:keep_z]
        print(clip, 'trim', keep_a, keep_z, 'of', len(sm))
    n = len(frames)
    FH0 = frames[0].shape[0]
    if sp.get('normH'):
        # keep his height steady (a turn swings him toward and away from the camera)
        tops = []
        for f in frames:
            ys = np.where((f[..., 3] > 60).any(axis=1))[0]; tops.append((ys.min(), ys.max()))
        hs = [b - a for a, b in tops]; H0 = hs[0]
        fac = [min(sp['normH'], max(1.0, H0 / h)) for h in hs]
        fac = [float(np.median(fac[max(0, i - 2): i + 3])) for i in range(n)]
        out = []
        for f, (t, b), z in zip(frames, tops, fac):
            if z > 1.005:
                im = Image.fromarray(f); W0, H0_ = im.size
                big = im.resize((round(W0 * z), round(H0_ * z)), Image.LANCZOS)
                bx = sum(bbox(f)[0::2]) / 2
                ox, oy = round(bx * z - bx), round(b * z - b)
                f = np.asarray(big.crop((ox, oy, ox + W0, oy + H0_)))
            out.append(f)
        frames = out
        print(clip, 'normH max', round(max(fac), 3))
    low_raw = np.array([lowest(f) if lowest(f) is not None else AY for f in frames], float)
    # planted-paw speed per frame (video px per output frame), for tracked clips
    v = [0.0] * n
    if sp.get('track'):
        P = [paw_runs(f) for f in frames]
        for i in range(n - 1):
            ds = []
            for x in P[i]:
                c = [y - x for y in P[i + 1] if abs(y - x) < 40 * step]
                if c: ds.append(min(c, key=abs))
            neg = [d for d in ds if d < -0.5]
            v[i] = -float(np.median(neg)) if neg else None
        v[-1] = None
        # fill gaps, smooth
        known = [i for i in range(n) if v[i] is not None]
        for i in range(n):
            if v[i] is None:
                if known:
                    j = min(known, key=lambda k: abs(k - i)); v[i] = v[j]
                else: v[i] = 0.0
        v = [float(np.median(v[max(0, i - 2): i + 3])) for i in range(n)]
    # airborne frames (raw feet well above the ground line)
    air = [bool(l < AY - sp.get('airThr', 22)) for l in low_raw]
    # ground lock
    if sp.get('ground', True):
        k = 5
        cut = [lowest(f) is not None and lowest(f) >= FH0 - 3 for f in frames]
        lr = np.array([AY if c_ else l for l, c_ in zip(low_raw, cut)], float)
        sm = [float(np.median(lr[max(0, i - k // 2): i + k // 2 + 1])) for i in range(n)]
        out = []
        for f, l, c_ in zip(frames, sm, cut):
            dy = 0 if c_ else int(round(AY - l))
            if c_:
                f = f.copy(); f[AY + 2:] = 0
            if dy:
                g = np.zeros_like(f)
                if dy > 0: g[dy:] = f[:-dy]
                else: g[:dy] = f[-dy:]
                f = g
            out.append(f)
        frames = out
    loop = None
    if sp.get('autoloop'):
        lo, hi = int(sp['autoloop'][0] * fps), int(sp['autoloop'][1] * fps)
        a0 = int(sp.get('loopFrom', 0) * fps); a1 = int(sp.get('loopTo', n / fps) * fps)
        small = [np.asarray(Image.fromarray(f[..., 3]).resize((278, 208))) / 255 for f in frames]
        best = (-1, 0, 0)
        for i in range(a0, min(n, a1)):
            for j in range(i + lo, min(n, a1, i + hi + 1)):
                val = sim(small[i], small[j])
                if val > best[0]: best = (val, i, j)
        loop = [best[1], best[2]]
        print(clip, 'loop', best)
    elif sp.get('loop'):
        loop = [0, n]
    boxes = [b for b in (bbox(f) for f in frames) if b]
    FH, FW = frames[0].shape[:2]
    ux0 = max(0, min(b[0] for b in boxes) - 4); uy0 = max(0, min(b[1] for b in boxes) - 4)
    ux1 = min(FW - 1, max(b[2] for b in boxes) + 4); uy1 = min(FH - 1, max(b[3] for b in boxes) + 4)
    cw, ch = ux1 - ux0 + 1, uy1 - uy0 + 1
    W, H = round(cw * SCALE), round(ch * SCALE)
    cols = max(1, min(n, 8192 // W)); rows = math.ceil(n / cols)
    sheet = Image.new('RGBA', (cols * W, rows * H), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        im = Image.fromarray(f).crop((ux0, uy0, ux1 + 1, uy1 + 1)).resize((W, H), Image.LANCZOS)
        sheet.paste(im, ((i % cols) * W, (i // cols) * H))
    sheet.save(f'{OUT}/{clip}.webp', 'WEBP', quality=sp.get('q', 82), method=6)
    c0 = (boxes[0][0] + boxes[0][2]) / 2; c1 = (boxes[-1][0] + boxes[-1][2]) / 2
    meta['clips'][clip] = {'n': n, 'fps': round(fps * sp.get('speed', 1), 2), 'w': W, 'h': H, 'cols': cols,
        'ax': round((AX - ux0) * SCALE, 2), 'ay': round((AY - uy0) * SCALE, 2),
        'loop': loop, 'dx': round(float(c1 - c0), 1),
        'v': [round(x, 2) for x in v] if sp.get('track') else None,
        'air': [i for i, a in enumerate(air) if a] if sp.get('airborne') else None,
        'bytes': os.path.getsize(f'{OUT}/{clip}.webp')}
    print(clip, n, 'frames', W, 'x', H, os.path.getsize(f'{OUT}/{clip}.webp') // 1024, 'KB', 'loop', loop,
          'v~', round(float(np.median([x for x in v if x])), 2) if any(v) else 0)
json.dump(meta, open(f'{OUT}/cat.json', 'w'), indent=1, default=float)
