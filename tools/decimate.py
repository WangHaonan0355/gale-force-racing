import bpy, os, sys, time
root = r'D:\deepseek\galeforce\assets'
jobs = [('fir_tree_01', 26000), ('island_tree_01', 26000), ('coast_rocks_02', 11000), ('concrete_road_barrier', 6000), ('grass_medium_01', 5000)]
os.makedirs(os.path.join(root, 'lowpoly'), exist_ok=True)
for name, target in jobs:
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(root, 'models', name, name + '.gltf'))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    total = sum(len(m.data.polygons) for m in meshes)
    # 材质保留，贴图打包进 glb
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
                        except Exception as e: pass
    for o in bpy.context.scene.objects: o.select_set(True)
    out = os.path.join(root, 'lowpoly', name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True)
    print('DONE', name, 'polys', total, '->', round(ratio, 4), 'out MB', round(os.path.getsize(out) / 1e6, 2), 'sec', round(time.time() - t0), flush=True)
