// Positionen bleiben FLOAT, damit Lift, Kugeln und Ghost direkt verschoben werden können.
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const path = fileURLToPath(new URL('../public/fixture/fixture.glb', import.meta.url));
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const document = await io.read(path);
await document.transform(
  reorder({ encoder: MeshoptEncoder }),
  quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/ }),
);
// Ohne quantisierte POSITION meldet die Bibliothek die SHORT-Normalen nicht automatisch an.
document.createExtension(KHRMeshQuantization).setRequired(true);
document.createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(path, document);
