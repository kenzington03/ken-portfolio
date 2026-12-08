# Per frame, the top edge of his back at 11 points from the root of the tail to the shoulders
# (sheet px relative to the anchor), for the glowing spikes drawn during zoomies.
import json, sys
from PIL import Image
import numpy as np
P = sys.argv[1]
M = json.load(open(f'{P}/cat.json')); BL = M['baseLen'] * M['scale']
out = {}
for clip in ['run', 'walk', 'jump', 'turn', 'idle', 'stretch', 'play', 'scratch', 'eat']:
    c = M['clips'].get(clip)
    if not c: continue
    sh = np.asarray(Image.open(f'{P}/{clip}.webp').convert('RGBA'))[..., 3]
    xs = np.linspace(-0.2, 0.19, 11) * BL
    frames = []
    for f in range(c['n']):
        sx, sy = (f % c['cols']) * c['w'], (f // c['cols']) * c['h']
        a = sh[sy:sy + c['h'], sx:sx + c['w']] > 140
        y0 = max(0, int(c['ay'] - 0.85 * BL)); y1 = int(c['ay'] - 0.18 * BL)
        pts = []
        for x in xs:
            col = int(round(c['ax'] + x))
            if col < 0 or col >= c['w']: pts.append(None); continue
            ys = np.where(a[y0:y1, col])[0]
            pts.append(None if not len(ys) else int(y0 + ys[0] - c['ay']))
        v = [p for p in pts if p is not None]
        if len(v) >= 6:   # drop a tail that curls over the back: points far above their neighbours
            med = np.median(v)
            pts = [p if p is not None and p > med - 0.12 * BL else None for p in pts]
        frames.append([[int(round(x)), p] if p is not None else None for x, p in zip(xs, pts)])
    out[clip] = frames
json.dump(out, open(f'{P}/spine.json', 'w'), separators=(',', ':'))
import os; print(os.path.getsize(f'{P}/spine.json'), {k: len(v) for k, v in out.items()})
