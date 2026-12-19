import bpy, os, time, glob
root = r'D:\deepseek\galeforce\assets'
T = {'coastal_cliff_01': 60000, 'coastal_cliff_02': 70000, 'namaqualand_cliff_02': 40000, 'rock_face_01': 12000,
     'boulder_01': 5000, 'namaqualand_boulders_01': 4000, 'sand_rocks_small_01': 9000,
     'modular_street_seating': 7000, 'painted_wooden_bench': 630, 'fire_hydrant': 5000, 'planter_box_01': 8094,
     'wooden_barrels_01': 6000, 'modular_electricity_poles': 9000, 'street_lamp_02': 7000,
     'modular_wooden_pier': 12000, 'bronze_whale_statue': 3816, 'fern_02': 6232, 'grass_bermuda_01': 941,
     'flower_empodium': 3053, 'flower_gazania': 6000, 'shrub_02': 5000, 'tree_stump_01': 5000}
for name, target in T.items():
    out = os.path.join(root, 'lowpoly', name + '.glb')
    if os.path.exists(out): print('HAVE', name, flush=True); continue
    gl = glob.glob(os.path.join(root, 'models', name, '*.gltf'))
    if not gl: print('MISS', name, flush=True); continue
    t0 = time.time()
    try:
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
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True)
        print('DONE', name, total, '->', round(ratio, 4), round(os.path.getsize(out) / 1e6, 2), 'MB', round(time.time() - t0), 's', flush=True)
    except Exception as e:
        print('FAIL', name, str(e)[:80], flush=True)
