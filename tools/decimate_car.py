import bpy, os, time
src = r'D:\deepseek\galeforce\assets\cars\ferrari_plain.glb'
out = r'D:\deepseek\galeforce\assets\cars\ferrari_lod.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
total = sum(len(m.data.polygons) for m in meshes)
print('TOTAL', total, flush=True)
ratio = min(1.0, 60000 / max(1, total))
for o in meshes:
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio; mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
for o in bpy.context.scene.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True)
print('DONE', round(ratio, 3), round(os.path.getsize(out) / 1e6, 2), 'MB', flush=True)

