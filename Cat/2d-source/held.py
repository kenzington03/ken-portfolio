import json, glob, math, os
from PIL import Image
import numpy as np
SCALE=0.30; F=1.05; OUT='out2'
fr=[np.asarray(Image.open(f).convert('RGBA')).copy() for f in sorted(glob.glob('frames/held/*.png'))]
for a in fr: a[...,3][a[...,3]<14]=0
m0=fr[0][...,3]>100; ys=np.where(m0.any(1))[0]; t,b=ys.min(),ys.max(); H=b-t
def left_at(y): xs=np.where(m0[y])[0]; return xs.min()
ys_=int(t+0.075*H); scruff=(left_at(ys_)+14, ys_)
yb=int(t+0.62*H); butt=(left_at(yb)+18, yb)
sub=m0.copy(); sub[:int(t+0.08*H)]=0; sub[int(t+0.72*H):]=0
yy,xx=np.nonzero(sub); com=(xx.mean(), yy.mean())
print('scruff',scruff,'butt',butt,'com',com)
boxes=[]
for a in fr:
    ys2,xs2=np.where(a[...,3]>40); boxes.append((xs2.min(),ys2.min(),xs2.max(),ys2.max()))
x0=max(0,min(q[0] for q in boxes)-4); y0=max(0,min(q[1] for q in boxes)-4)
x1=max(q[2] for q in boxes)+4; y1=max(q[3] for q in boxes)+4
s=SCALE*F; W,Hh=round((x1-x0+1)*s),round((y1-y0+1)*s)
n=len(fr)-1   # last frame == first: drop it for a clean loop
cols=max(1,min(n,8192//W)); rows=math.ceil(n/cols)
sheet=Image.new('RGBA',(cols*W,rows*Hh))
for i in range(n):
    im=Image.fromarray(fr[i]).crop((x0,y0,x1+1,y1+1)).resize((W,Hh),Image.LANCZOS)
    sheet.paste(im,((i%cols)*W,(i//cols)*Hh))
sheet.save(f'{OUT}/held.webp','WEBP',quality=74,method=6)
M=json.load(open(f'{OUT}/cat.json'))
ax,ay=(scruff[0]-x0)*s,(scruff[1]-y0)*s
P=lambda p:[round((p[0]-x0)*s-ax,2),round((p[1]-y0)*s-ay,2)]
M['clips']['held']={'n':n,'fps':24,'w':W,'h':Hh,'cols':cols,'ax':round(ax,2),'ay':round(ay,2),'loop':[0,n],'dx':0,'v':None,'air':None,
  'pts':{'butt':P(butt),'com':P(com)},'bytes':os.path.getsize(f'{OUT}/held.webp')}
M['v']=2
json.dump(M,open(f'{OUT}/cat.json','w'),indent=1,default=float)
print(M['clips']['held'])
# preview: frame 0 with points
im=sheet.crop((0,0,W,Hh)).copy(); from PIL import ImageDraw; d=ImageDraw.Draw(im)
for p,c in [((ax,ay),'red'),((ax+P(butt)[0],ay+P(butt)[1]),'blue'),((ax+P(com)[0],ay+P(com)[1]),'lime')]:
    d.ellipse((p[0]-4,p[1]-4,p[0]+4,p[1]+4),fill=c)
bg=Image.new('RGBA',im.size,(230,230,230,255)); bg.alpha_composite(im); bg.convert('RGB').resize((W*2,Hh*2)).save('t/held_pts.jpg')
