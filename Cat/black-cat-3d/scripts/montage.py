import sys, glob, os, re
from PIL import Image, ImageDraw
out, cols = sys.argv[1], int(sys.argv[3]) if len(sys.argv) > 3 else 6
files = sorted(glob.glob(f'{out}/*.png')); files = [f for f in files if not os.path.basename(f).startswith('_')]
groups = {}
for f in files:
    m = re.match(r'(.+)_(\d+)\.png', os.path.basename(f)); groups.setdefault(m.group(1), []).append((int(m.group(2)), f))
for name, items in groups.items():
    items.sort(); w, h = 400, 300
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * w, rows * h), 'white')
    for i, (fr, f) in enumerate(items):
        im = Image.open(f).convert('RGB').resize((w, h))
        d = ImageDraw.Draw(im); d.text((4, 4), f'{name} f{fr}', fill='black')
        sheet.paste(im, ((i % cols) * w, (i // cols) * h))
    sheet.save(f'{out}/_{name}.png')
    print('SHEET', f'{out}/_{name}.png')
