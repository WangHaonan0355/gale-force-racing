import os, json, struct, glob
root = r'D:\deepseek\galeforce\assets'
os.makedirs(os.path.join(root, 'glb'), exist_ok=True)
def pack(gltf_path, out_path):
    base = os.path.dirname(gltf_path)
    j = json.load(open(gltf_path, encoding='utf-8'))
    bin_data = b''
    if j.get('buffers'):
        bin_data = open(os.path.join(base, j['buffers'][0]['uri']), 'rb').read()
        j['buffers'][0].pop('uri', None); j['buffers'][0]['byteLength'] = len(bin_data)
    views = j.setdefault('bufferViews', [])
    pad = (4 - len(bin_data) % 4) % 4; bin_data += b'\x00' * pad
    for img in j.get('images', []):
        uri = img.get('uri')
        if not uri or uri.startswith('data:'): continue
        data = open(os.path.join(base, uri), 'rb').read()
        while len(bin_data) % 4: bin_data += b'\x00'
        views.append({'buffer': 0, 'byteOffset': len(bin_data), 'byteLength': len(data)})
        bin_data += data
        img.pop('uri', None); img['bufferView'] = len(views) - 1
        img['mimeType'] = 'image/png' if uri.lower().endswith('.png') else 'image/jpeg'
    j['buffers'] = [{'byteLength': len(bin_data)}]
    js = json.dumps(j, separators=(',', ':')).encode('utf-8'); js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_data)
    with open(out_path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(bin_data), b'BIN\x00')); f.write(bin_data)
    tris = 0
    for m in j.get('meshes', []):
        for p in m.get('primitives', []):
            if 'indices' in p: tris += j['accessors'][p['indices']]['count'] // 3
            else: tris += j['accessors'][p['attributes']['POSITION']]['count'] // 3
    return tris, len(bin_data)
for g in glob.glob(os.path.join(root, 'models', '*', '*.gltf')):
    name = os.path.basename(os.path.dirname(g))
    out = os.path.join(root, 'glb', name + '.glb')
    tris, sz = pack(g, out)
    print(name, 'tris', tris, 'glb MB', round(sz / 1e6, 2))
