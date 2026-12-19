import bpy, os, time, glob
root = r'D:\deepseek\galeforce\assets'
T = {'potted_plant_01': 8000, 'bronze_shark_statue': 7334, 'horse_statue_01': 7000, 'large_iron_gate': 8000, 'modular_chainlink_fence': 8000, 'planter_box_02': 10944}
for name, target in T.items():
    out = os.path.join(root, 'lowpoly', name + '.glb')
    if os.path.exists(out): print('HAVE', name, flush=True); continue
    gl = glob.glob(os.path.join(root, 'models', name, '*.gltf'))
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=gl[0])
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    total = sum(len(m.data.polygons) for m in meshes); ratio = min(1.0, target / max(1, total))
    for o in meshes:
        bpy.context.view_layer.objects.active = o
        if o.data.shape_keys: o.shape_key_clear()
        if ratio < 1:
            mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio; mod.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier=mod.name)
        for m in o.data.materials:
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image and not n.image.packed_file:
                        try: n.image.pack()
                        except Exception: pass
    for o in bpy.context.scene.objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True)
    print('DONE', name, total, round(ratio, 3), round(os.path.getsize(out) / 1e6, 2), 'MB', round(time.time() - t0), 's', flush=True)
