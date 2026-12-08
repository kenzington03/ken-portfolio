#!/bin/bash
# usage: tst.sh outdir "Clip:n Clip:n" ; bakes listed clips then renders side+front34 sheet
B=/Applications/Blender.app/Contents/MacOS/Blender
cd /private/tmp/catwork/v3
OUT=$1; shift; SPECS="$@"
NAMES=$(for s in $SPECS; do echo -n "${s%%:*} "; done)
$B -b src2.blend --python build.py -- $NAMES 2>&1 | grep -E "Error|Traceback|line [0-9]" | head -20
rm -rf $OUT
for V in side front34; do VIEW=$V $B -b cat_anim.blend --python render.py -- $OUT/$V $SPECS >/dev/null 2>&1; done
python3 - "$OUT" <<'PY'
import sys,glob
from PIL import Image, ImageDraw
out=sys.argv[1]
fs=sorted(glob.glob(out+'/side/*.png'))
w,h=400,300
sheet=Image.new('RGB',(2*w,len(fs)*h),'white')
for i,f in enumerate(fs):
    for j,v in enumerate(('side','front34')):
        g=f.replace('/side/','/'+v+'/'); im=Image.open(g).convert('RGB'); ImageDraw.Draw(im).text((4,4),g.split('/')[-1],fill='black')
        sheet.paste(im,(j*w,i*h))
sheet.save(out+'/_sheet.png'); print('SHEET',out+'/_sheet.png')
PY
