import bpy, os, sys, time
root = r'D:\deepseek\galeforce\assets'
jobs = [('pine_tree_01', 20000), ('jacaranda_tree', 24000), ('island_tree_02', 20000), ('shrub_01', 6000), ('street_lamp_01', 5000), ('tree_small_02', 12000)]
import glob
for name, target in jobs:
    gl = glob.glob(os.path.join(root, 'models', name, '*.gltf'))
    if not gl: print('SKIP', name, flush=True); continue
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=gl[0])
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    total = sum(len(m.data.polygons) for m in meshes)
    ratio = min(1.0, target / max(1, total))
    for o in meshes:
        bpy.context.view_layer.objects.active = o
        if ratio < 1:
            mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio; mod.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier=mod.name)
        for m in o.data.materials:
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image and not n.image.packed_file:
                        try: n.image.pack()
                        except Exception: pass
    for o in bpy.context.scene.objects: o.select_set(True)
    out = os.path.join(root, 'lowpoly', name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True)
    print('DONE', name, 'polys', total, '->', round(ratio, 4), 'MB', round(os.path.getsize(out) / 1e6, 2), 's', round(time.time() - t0), flush=True)
