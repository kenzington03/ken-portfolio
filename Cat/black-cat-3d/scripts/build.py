import bpy, sys, importlib
sys.path.insert(0, '/private/tmp/catwork/v3')
import catlib, clips
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
catlib.build_rig()
rig = catlib.Rig()
names = argv or list(clips.CLIPS)
for n in names:
    N, fn, cyc = clips.CLIPS[n]()
    catlib.bake(rig, n, N, fn, cyc)
    print('BAKED', n, N)
a = rig.a
a.animation_data.action = bpy.data.actions['Idle'] if 'Idle' in bpy.data.actions else None
bpy.ops.wm.save_as_mainfile(filepath='/private/tmp/catwork/v3/cat_anim.blend')
