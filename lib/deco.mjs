import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
const decoder = await draco3d.createDecoderModule({}); const encoder = await draco3d.createEncoderModule({});
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': decoder, 'draco3d.encoder': encoder });
const doc = await io.read('D:/deepseek/galeforce/assets/cars/ferrari.glb'); doc.getRoot().listExtensionsUsed().forEach((e) => e.dispose());
await io.write('D:/deepseek/galeforce/assets/cars/ferrari_plain.glb', doc);
console.log('converted');

