import bpy, sys, math, os
argv = sys.argv[sys.argv.index('--') + 1:]
out = argv[0]; specs = argv[1:]  # "Clip:nframes" ; view via env VIEW
os.makedirs(out, exist_ok=True)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'OBJECT'
sc.display.shading.show_shadows = True
sc.display.shading.show_cavity = True
sc.render.resolution_x, sc.render.resolution_y = 400, 300
sc.render.film_transparent = False
bpy.ops.mesh.primitive_plane_add(size=3, location=(0, 0, 0))
bpy.context.active_object.color = (0.85, 0.85, 0.85, 1)
cat = bpy.data.objects['mesh_cat']
if os.environ.get('SUB'):
    m_ = cat.modifiers.new('S', 'SUBSURF'); m_.levels = 2
cat.color = (0.22, 0.22, 0.25, 1)
for o in bpy.data.objects:
    if o.name.startswith(('eye','pupil','nose')): o.color = (0.6, 0.9, 0.3, 1)
cam_d = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cam_d); sc.collection.objects.link(cam)
sc.camera = cam
view = os.environ.get('VIEW', 'side')
cam_d.type = 'ORTHO'; cam_d.ortho_scale = float(os.environ.get('SCALE', '0.72'))
if view == 'side':
    cam.location = (-0.07, -3, 0.72); cam.rotation_euler = (math.radians(79), 0, 0)
elif view == 'front34':
    cam.location = (1.9, -2.2, 1.0); cam.rotation_euler = (math.radians(72), 0, math.radians(41))
    cam.location.z = 0.95
elif view == 'top':
    cam.location = (-0.05, 0, 3); cam.rotation_euler = (0, 0, 0)
elif view == 'top34':
    cam.location = (0.9, -1.2, 1.9); cam.rotation_euler = (math.radians(38), 0, math.radians(37))
elif view == 'back34':
    cam.location = (-1.9, -2.2, 1.0); cam.rotation_euler = (math.radians(72), 0, math.radians(-41))
a = bpy.data.objects['Armature']
a.animation_data_create()
for spec in specs:
    name, n = spec.split(':'); n = int(n)
    act = bpy.data.actions[name]
    a.animation_data.action = act
    if a.animation_data.action_slot is None and len(act.slots):
        a.animation_data.action_slot = act.slots[0]
    s, e = int(act.frame_range[0]), int(act.frame_range[1])
    frames = [round(s + (e - s) * i / max(n - 1, 1)) for i in range(n)]
    for f in frames:
        sc.frame_set(f)
        if os.environ.get('CENTER'):
            from mathutils import Vector
            me_ = cat.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            vs = [cat.matrix_world @ v.co for v in me_.vertices]
            c_ = Vector([(min(v[i] for v in vs) + max(v[i] for v in vs)) / 2 for i in range(3)])
            fwd = cam.rotation_euler.to_matrix() @ Vector((0, 0, -1))
            cam.location = c_ - fwd * 3
        sc.render.filepath = f'{out}/{name}_{f:03d}.png'
        bpy.ops.render.render(write_still=True)
