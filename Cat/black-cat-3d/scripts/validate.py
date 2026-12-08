import bpy, sys
sys.path.insert(0,'/private/tmp/catwork/v3')
import catlib, clips
catlib.build_rig(); rig=catlib.Rig()
for name, c in clips.CLIPS.items():
    N, fn, _ = c(); worst=(0,None,None)
    for t in range(N+1):
        rig.apply(fn(t)); bpy.context.view_layer.update()
        for f,v in catlib.FEET.items():
            if f not in rig.targets: continue
            tg=rig.targets[f]
            if tg.z>rig.rest_ball[f].z+0.004: continue
            got=rig.a.pose.bones[f'leg_{v}_3'].tail
            err=((got.x-tg.x)**2+(got.z-tg.z)**2)**0.5
            if err>worst[0]: worst=(err,t,f)
    print("VAL", name, "max grounded-foot miss %.4f" % worst[0], "frame", worst[1], worst[2])
