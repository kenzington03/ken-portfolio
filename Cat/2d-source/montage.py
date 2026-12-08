import json,sys
from PIL import Image, ImageDraw
M=json.load(open('out/cat.json'))
for clip in sys.argv[1:]:
    c=M['clips'][clip]; im=Image.open(f'out/{clip}.webp')
    every=max(1,c['n']//24); idx=list(range(0,c['n'],every))
    cols=6; rows=(len(idx)+cols-1)//cols
    W,H=c['w'],c['h']
    out=Image.new('RGB',(cols*W,rows*H),(235,235,235)); d=ImageDraw.Draw(out)
    for k,f in enumerate(idx):
        sx=(f%c['cols'])*W; sy=(f//c['cols'])*H
        fr=im.crop((sx,sy,sx+W,sy+H)); ox=(k%cols)*W; oy=(k//cols)*H
        out.paste(fr,(ox,oy),fr)
        d.line([(ox,oy+c['ay']),(ox+W,oy+c['ay'])],fill=(255,0,0)); d.line([(ox+c['ax'],oy),(ox+c['ax'],oy+H)],fill=(0,0,255))
        d.text((ox+3,oy+3),str(f),fill=(0,0,0))
    out.save(f't/m_{clip}.jpg',quality=80); print(clip,c['n'],c['fps'],out.size)
