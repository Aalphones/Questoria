import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';

export function generate(params, textures) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./generators/thread.mjs', import.meta.url), {
      workerData: { params, textures },
    });
    const timer = setTimeout(() => {
      reject(Object.assign(new Error('Scene timeout'), { code: 'scene_timeout' }));
      void worker.terminate();
    }, 60_000);
    worker.once('message', data => resolve(Buffer.from(data)));
    worker.once('error', reject);
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Generator ohne Ergebnis beendet'));
    });
  });
}

export async function scene(call, { input, draft_id, job_id }) {
  const { generator_id, generator_version, build_id, input_hash, params, material_hashes } = input;
  if (generator_id !== 'building_modular_v1' || generator_version !== 1 || !/^[a-f0-9]{32}$/.test(build_id)) {
    throw new Error('Unbekannter Build');
  }
  const textures = {};
  const downloads = new Map();
  for (const slot of ['wall', 'roof', 'trim']) {
    const asset_id = params.materials[slot];
    if (!downloads.has(asset_id)) {
      const asset = await call('get_asset', { asset_id, context: { draft_id }, job_id });
      downloads.set(asset_id, { bytes: Buffer.from(asset.preview, 'base64'), mime: asset.metadata.mime });
    }
    const texture = downloads.get(asset_id);
    if (createHash('sha256').update(texture.bytes).digest('hex') !== material_hashes[slot]) {
      throw new Error('Textur stimmt nicht mit dem Auftrag überein');
    }
    textures[slot] = texture;
  }
  const bytes = await generate(params, textures);
  // Manifest direkt aus dem JSON-Chunk der erzeugten GLB übernehmen.
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const result = { ...gltf.scenes[gltf.scene].extras, input_hash };
  const out = new URL('./out/', import.meta.url);
  await mkdir(out, { recursive: true });
  await writeFile(new URL(build_id + '.glb', out), bytes);
  return { bytes, result, role: 'model', extension: 'glb', mime: 'model/gltf-binary',
    model: generator_id + '@' + generator_version };
}
