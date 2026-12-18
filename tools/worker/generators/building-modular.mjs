import { Document, NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';

const round = value => Math.round(value * 10000) / 10000;
const point = (...values) => values.map(round);

// Flache Normalen pro Dreieck. Alle Koordinaten liegen im selben lokalen Raum (Y oben).
function surface() {
  const positions = [], normals = [], uv = [];
  function triangle(a, b, c, tex = [0, 1, 1, 1, 1, 0]) {
    const [x, y, z] = b.map((v, i) => v - a[i]);
    const [u, v, w] = c.map((n, i) => n - a[i]);
    const cross = [y * w - z * v, z * u - x * w, x * v - y * u];
    const length = Math.hypot(...cross);
    const normal = cross.map(n => round(n / length));
    positions.push(...a, ...b, ...c);
    normals.push(...normal, ...normal, ...normal);
    uv.push(...tex);
  }
  function quad(a, b, c, d) {
    triangle(a, b, c);
    triangle(a, c, d, [0, 1, 1, 0, 0, 0]);
  }
  return { positions, normals, uv, triangle, quad };
}

function box(mesh, x, z, bottom, top) {
  const base = [[-x, z], [x, z], [x, -z], [-x, -z]];
  const lower = base.map(([a, b]) => point(a, bottom, b));
  const upper = base.map(([a, b]) => point(a, top, b));
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    mesh.quad(lower[i], lower[next], upper[next], upper[i]);
  }
  mesh.quad(...upper);
  mesh.quad(...lower.reverse());
}

function gable(mesh, x, z, y, top) {
  const a = point(-x, y, z), b = point(x, y, z), c = point(0, top, z);
  const d = point(-x, y, -z), e = point(x, y, -z), f = point(0, top, -z);
  mesh.triangle(a, b, c, [0, 1, 1, 1, 0.5, 0]);
  mesh.triangle(e, d, f, [0, 1, 1, 1, 0.5, 0]);
  mesh.quad(a, c, f, d);
  mesh.quad(c, b, e, f);
  mesh.quad(d, e, b, a);
}

// Lokale Fassadenachsen: von außen gesehen nach rechts und nach oben.
function facade(meshes, p, count, distance, dx, dz, front) {
  const { trim, glass } = meshes;
  const half = Math.min(0.7, p.bay_width_m * 0.26);
  for (let floor = 0; floor < p.floors; floor++) {
    for (let bay = 0; bay < count; bay++) {
      const door = front && floor === 0 && bay === 0;
      if (!door && p.window_style === 'none') continue;
      const center = (bay - (count - 1) / 2) * p.bay_width_m;
      const base = floor * p.floor_height_m + (door ? 0 : 0.75);
      const arch = !door && p.window_style === 'arched';
      const height = door ? 2.1 : arch ? 0.86 : 2 * half;
      function at(u, v, depth) {
        const t = center + u, r = distance + depth;
        return point(t * dx - r * dz, base + v, t * dz + r * dx);
      }
      function panel(mesh, left, bottom, right, top, depth) {
        mesh.quad(at(left, bottom, depth), at(right, bottom, depth),
          at(right, top, depth), at(left, top, depth));
      }
      panel(door ? trim : glass, -half, 0, half, height, 0.01);
      panel(trim, -half, 0, -half + 0.09, height, 0.02);
      panel(trim, half - 0.09, 0, half, height, 0.02);
      if (!door) {
        panel(trim, -half, 0, half, 0.09, 0.02);
        panel(trim, -0.035, 0.09, 0.035, height - (arch ? 0 : 0.09), 0.02);
      }
      if (!arch) {
        panel(trim, -half + 0.09, height - 0.09, half - 0.09, height, 0.02);
        continue;
      }
      const arc = (i, radius, depth) => at(radius * Math.cos(i * Math.PI / 16),
        height + radius * Math.sin(i * Math.PI / 16), depth);
      for (let i = 0; i < 16; i++) {
        glass.triangle(at(0, height, 0.01), arc(i, half, 0.01), arc(i + 1, half, 0.01));
        trim.quad(arc(i, half, 0.02), arc(i + 1, half, 0.02),
          arc(i + 1, half - 0.09, 0.02), arc(i, half - 0.09, 0.02));
      }
    }
  }
}

export async function build(params, textures) {
  const doc = new Document();
  const io = new NodeIO().registerExtensions([EXTTextureWebP]);
  const scene = doc.createScene('building');
  doc.getRoot().setDefaultScene(scene);
  const buffer = doc.createBuffer();
  const x = params.bays_x * params.bay_width_m / 2;
  const z = params.bays_z * params.bay_width_m / 2;
  const y = params.floors * params.floor_height_m;
  const top = y + (params.roof === 'gable' ? x * 0.45 : 0.2);
  const meshes = { wall: surface(), roof: surface(), trim: surface(), glass: surface(), collider: surface() };
  box(meshes.wall, x, z, 0, y);
  if (params.roof === 'gable') gable(meshes.roof, x + 0.15, z + 0.15, y, top);
  else box(meshes.roof, x + 0.15, z + 0.15, y, top);
  facade(meshes, params, params.bays_x, z, 1, 0, true);
  facade(meshes, params, params.bays_z, x, 0, -1, false);
  facade(meshes, params, params.bays_x, z, -1, 0, false);
  facade(meshes, params, params.bays_z, x, 0, 1, false);
  box(meshes.collider, x, z, 0, top);

  function attribute(type, values) {
    return doc.createAccessor().setType(type).setBuffer(buffer).setArray(new Float32Array(values));
  }
  let triangles = 0;
  for (const [name, data] of Object.entries(meshes)) {
    if (!data.positions.length) continue;
    triangles += data.positions.length / 9;
    const primitive = doc.createPrimitive().setAttribute('POSITION', attribute('VEC3', data.positions))
      .setAttribute('NORMAL', attribute('VEC3', data.normals));
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive));
    scene.addChild(node);
    if (name === 'collider') {
      node.setExtras({ collider: true });
      continue;
    }
    const material = doc.createMaterial(name).setMetallicFactor(0).setRoughnessFactor(0.85);
    primitive.setMaterial(material);
    if (name === 'glass') {
      material.setBaseColorFactor([0.06, 0.15, 0.21, 1]);
      continue;
    }
    const { bytes, mime } = textures[name];
    if (mime === 'image/webp') doc.createExtension(EXTTextureWebP).setRequired(true);
    material.setBaseColorTexture(doc.createTexture(name).setImage(bytes).setMimeType(mime));
    primitive.setAttribute('TEXCOORD_0', attribute('VEC2', data.uv));
  }
  const anchors = { door: point(params.bay_width_m / 2 - x, 0, z), roof_top: point(0, top, 0) };
  for (const [name, location] of Object.entries(anchors)) {
    scene.addChild(doc.createNode('anchor_' + name).setTranslation(location));
  }
  const bounds = { min: point(-x - 0.15, 0, -z - 0.15), max: point(x + 0.15, top, z + 0.15) };
  scene.setExtras({ bounds, triangles, anchors, compiler_version: 1 });
  return io.writeBinary(doc);
}
