import bpy
a=bpy.data.objects['Armature']; a.animation_data.action=bpy.data.actions['Idle']
keep={'Armature','mesh_cat','eye_L','eye_R','pupil_L','pupil_R','nose'}
for o in bpy.data.objects: o.select_set(o.name in keep)
bpy.ops.export_scene.gltf(filepath="/Users/kennethanandan/Library/Application Support/Claude/scratch-workspaces/48265fb4-5c8c-4733-a9ec-6025fd87dcc8/e660a6f7-cdf9-407e-a447-524d9395b84e/scratch-2026-11-27-1016a1/cat-animations/black_cat.glb", export_format='GLB', use_selection=True,
    export_apply=True, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
    export_anim_single_armature=True, export_reset_pose_bones=True, export_def_bones=False)
bpy.ops.wm.save_as_mainfile(filepath="/Users/kennethanandan/Library/Application Support/Claude/scratch-workspaces/48265fb4-5c8c-4733-a9ec-6025fd87dcc8/e660a6f7-cdf9-407e-a447-524d9395b84e/scratch-2026-11-27-1016a1/cat-animations/black_cat_animated.blend", copy=True)
print('EXPORT OK', [x.name for x in bpy.data.actions])
