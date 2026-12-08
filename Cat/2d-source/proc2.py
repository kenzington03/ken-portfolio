import json, glob, math, os, sys
from PIL import Image
import numpy as np
SCALE=0.30; OUT='out2'
M=json.load(open(f'{OUT}/cat.json'))
def runs(line):
    xs=np.where(line)[0]
    if not len(xs): return []
    out=[]; s=p=xs[0]
    for x in xs[1:]:
        if x>p+1: out.append((s,p)); s=x
        p=x
    out.append((s,p)); return out
def load(clip):
    fr=[np.asarray(Image.open(f).convert('RGBA')).copy() for f in sorted(glob.glob(f'frames/{clip}/*.png'))]
    for a in fr: a[...,3][a[...,3]<14]=0
    return fr[:-1]   # last == first: a clean loop
def sheet(clip, fr, F, anchor, extra):
    boxes=[]
    for a in fr:
        ys,xs=np.where(a[...,3]>40); boxes.append((xs.min(),ys.min(),xs.max(),ys.max()))
    x0=max(0,min(b[0] for b in boxes)-4); y0=max(0,min(b[1] for b in boxes)-4)
    x1=max(b[2] for b in boxes)+4; y1=max(b[3] for b in boxes)+4
    s=SCALE*F; W,H=round((x1-x0+1)*s),round((y1-y0+1)*s); n=len(fr)
    cols=max(1,min(n,8192//W)); rows=math.ceil(n/cols)
    sh=Image.new('RGBA',(cols*W,rows*H))
    for i,a in enumerate(fr):
        sh.paste(Image.fromarray(a).crop((x0,y0,x1+1,y1+1)).resize((W,H),Image.LANCZOS),((i%cols)*W,(i//cols)*H))
    sh.save(f'{OUT}/{clip}.webp','WEBP',quality=74,method=6)
    ax,ay=(anchor[0]-x0)*s,(anchor[1]-y0)*s
    P=lambda p:[round((p[0]-x0)*s-ax,2),round((p[1]-y0)*s-ay,2)]
    M['clips'][clip]={'n':n,'fps':24,'w':W,'h':H,'cols':cols,'ax':round(ax,2),'ay':round(ay,2),'loop':[0,n],'dx':0,'v':None,'air':None,
        'pts':{k:P(v) for k,v in extra.items()},'bytes':os.path.getsize(f'{OUT}/{clip}.webp')}
    print(clip,n,W,H,os.path.getsize(f'{OUT}/{clip}.webp')//1024,'KB',M['clips'][clip]['pts'])
    return x0,y0,s,ax,ay
# carry: side view, horizontal. Scale by torso depth against the base cat (172 video px).
fr=load('carry'); m=fr[0][...,3]>100
ys,xs=np.where(m); bx0,bx1=xs.min(),xs.max()
cx=int((bx0+bx1)/2)
r=runs(m[:,cx]); top,bot=r[0]
F=172/(bot-top); print('carry depth',bot-top,'F',F)
yy,xx=np.nonzero(m); com=(xx.mean(),yy.mean())
sheet('carry',fr,F,(cx,bot),{'com':com})
# climb: back view. Scale by torso width at mid-body against the same depth.
fr=load('climb'); m=fr[0][...,3]>100
ys,xs=np.where(m); t,b=ys.min(),ys.max(); H=b-t
ws=[max(e-s for s,e in runs(m[y])) for y in range(int(t+0.3*H),int(t+0.5*H),6)]
F=172/np.median(ws)*0.95; print('climb width',np.median(ws),'F',F)
cy=int(t+0.42*H); rr=max(runs(m[cy]),key=lambda q:q[1]-q[0]); cxx=(rr[0]+rr[1])/2
x0,y0,s,ax,ay=sheet('climb',fr,F,(cxx,cy),{'top':(cxx,t)})
# the line of his back, seen from behind: torso centre per height, shoulders to hips
spine=[]
for a in fr:
    mm=a[...,3]>120; pts=[]
    for fy in np.linspace(-0.3,0.18,7):
        y=int(cy+fy*H)
        rs=runs(mm[y]) if 0<=y<mm.shape[0] else []
        if not rs: pts.append(None); continue
        q=max(rs,key=lambda q:q[1]-q[0]); x=(q[0]+q[1])/2
        pts.append([int(round((x-x0)*s-ax)),int(round((y-y0)*s-ay))])
    spine.append(pts)
json.dump(spine,open(f'{OUT}/climb_spine.json','w'))
M['v']=3
json.dump(M,open(f'{OUT}/cat.json','w'),indent=1,default=float)
