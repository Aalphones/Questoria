// Prüft das gebaute Fixture gegen den Kontrakt der M0-Spielprobe:
// zweites UV-Set je statischem Mesh, Clipnamen und Größe der Figur, Erreichbarkeit der Route,
// Paketgröße unter public/. Exit-Code 1 bei jedem Verstoß.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = join(ROOT, 'public');
const SCENE_PATH = join(ROOT, 'fixture', 'scene.json');
const META_PATH = join(PUBLIC_DIR, 'fixture', 'meta.json');
const GLB_PATH = join(PUBLIC_DIR, 'fixture', 'fixture.glb');
const LIGHTMAP_PATH = join(PUBLIC_DIR, 'fixture', 'lightmap.png');

const BUDGET_BYTES = 20 * 1024 * 1024;
// Bewegungsmodell, auf das Phase 4 den Spielkern auslegt.
const JUMP_HEIGHT_M = 1.8;
const MAX_STEP_WITHOUT_JUMP_M = 0.55;
const MAX_RISE_PER_JUMP_M = 1.2;
const MAX_GAP_M = 2.5;
const SAMPLE_STEP_M = 0.1;
const HEIGHT_TOLERANCE_M = 0.05;
const LIFT_WAIT_TOLERANCE_M = 0.05;

const failures = [];
const fail = (message) => failures.push(message);
const step = (label) => console.log(`[check] ${label}`);

const scene = JSON.parse(readFileSync(SCENE_PATH, 'utf8'));
const meta = JSON.parse(readFileSync(META_PATH, 'utf8'));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const liftLow = liftBox(meta.moving_platform.from);
const liftHigh = liftBox(meta.moving_platform.to);

await checkStaticMeshes();
await checkCharacter();
checkLightmap();
checkRoute();
checkCollectibleReach();
checkBudget();
reportPlacedObjects();

if (failures.length > 0) {
  console.error(`\n${failures.length} Verstoß/Verstöße:`);
  for (const message of failures) console.error(`  - ${message}`);
  process.exit(1);
}
console.log('\nFixture erfüllt den Kontrakt.');

async function checkStaticMeshes() {
  step('statische Meshes mit TEXCOORD_1');
  const source = await io.readAsJSON(GLB_PATH);
  if (!source.json.extensionsUsed?.includes('EXT_meshopt_compression')) fail('meshopt-Kompression fehlt');
  const document = await io.readJSON(source);
  const materials = new Set(document.getRoot().listMaterials().map((material) => material.getName()));
  for (const name of meta.environment.reflective_materials) {
    if (!materials.has(name)) fail(`Spiegelmaterial "${name}" fehlt`);
  }
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getAttribute('POSITION')?.getComponentType() !== 5126) {
        fail(`"${mesh.getName()}": POSITION muss FLOAT sein`);
      }
    }
  }
  let triangles = 0;
  let primitiveCount = 0;
  const nodes = new Map(document.getRoot().listNodes().map((node) => [node.getName(), node]));
  for (const name of meta.static_mesh_names) {
    const mesh = nodes.get(name)?.getMesh();
    if (!mesh) {
      fail(`statisches Mesh "${name}" fehlt in fixture.glb`);
      continue;
    }
    const primitives = mesh.listPrimitives();
    primitiveCount += primitives.length;
    for (const primitive of primitives) {
      if (primitive.getMode() !== 4) fail(`"${name}": Dreiecke erwartet`);
      triangles += (primitive.getIndices() ?? primitive.getAttribute('POSITION')).getCount() / 3;
    }
    const missing = primitives.filter((primitive) => !primitive.getAttribute('TEXCOORD_1')).length;
    if (missing > 0) fail(`"${name}": ${missing} von ${primitives.length} Primitiven ohne TEXCOORD_1`);
  }
  step(`Statisch ${triangles} Dreiecke und ${primitiveCount} Primitive`);
  if (triangles < 200000 || triangles > 300000) fail('Dreieckszahl außerhalb von 200.000–300.000');
  if (primitiveCount > 110) fail('Mehr als 110 statische Primitive');
  const dynamicNames = [meta.moving_platform.mesh_name, meta.prefabs[meta.iso.ghost.prefab],
    ...meta.collectibles.map((item) => item.id)];
  for (const name of dynamicNames) {
    if (!nodes.get(name)?.getMesh()) fail(`eigenes Objekt "${name}" fehlt in fixture.glb`);
  }
  console.log(`  eigene Objekte vorhanden: ${dynamicNames.length} (Lift, Prefab, Kugeln)`);
}

async function checkCharacter() {
  step('Figur: Clipnamen und Größe');
  const document = await io.read(join(PUBLIC_DIR, meta.character.asset));
  const available = document.getRoot().listAnimations().map((animation) => animation.getName());
  console.log(`  vorhandene Clips: ${available.join(', ')}`);
  for (const [role, clip] of Object.entries(meta.character.clips)) {
    if (!available.includes(clip)) fail(`Clip "${clip}" für ${role} fehlt in ${meta.character.asset}`);
  }

  const sceneRoot = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0];
  const bounds = getBounds(sceneRoot);
  const height = bounds.max[1] - bounds.min[1];
  const scale = Math.round((meta.character.height_m / height) * 1000) / 1000;
  console.log(`  Bindepose-Höhe ${height.toFixed(3)} m, Fußpunkt y ${bounds.min[1].toFixed(3)}, Maßstab für ${meta.character.height_m} m: ${scale}`);
  if (Math.abs(scale - meta.character.scale) <= 0.001) return;
  if (Math.abs(scale - scene.character.scale) <= 0.001) {
    fail(`meta.json trägt character.scale ${meta.character.scale}, scene.json schon ${scale}; build:fixture erneut laufen lassen`);
  } else {
    const source = readFileSync(SCENE_PATH, 'utf8');
    const updated = source.replace(/("character": \{[^\n]*"scale": )[0-9.]+/, `$1${scale}`);
    if (updated === source) {
      fail(`character.scale ist ${meta.character.scale}, nötig ${scale}; scene.json ließ sich nicht anpassen`);
    } else {
      writeFileSync(SCENE_PATH, updated, 'utf8');
      fail(`character.scale war ${meta.character.scale}, in scene.json auf ${scale} gesetzt; build:fixture erneut laufen lassen`);
    }
  }
}

function checkLightmap() {
  step('Lightmap');
  const png = readFileSync(LIGHTMAP_PATH);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const expected = scene.bake.size_px;
  console.log(`  ${width}×${height} px, ${(png.length / 1048576).toFixed(2)} MiB`);
  if (width !== expected || height !== expected) fail(`lightmap.png ist ${width}×${height}, erwartet ${expected}×${expected}`);
}

// Stützflächen: Kollisionsboxen plus der Lift an seiner unteren oder oberen Stellung.
function liftBox(position) {
  const [sx, sy, sz] = meta.moving_platform.size;
  return {
    id: `${meta.moving_platform.id}@${position[1]}`,
    min: [position[0] - sx / 2, position[1] - sy / 2, position[2] - sz / 2],
    max: [position[0] + sx / 2, position[1] + sy / 2, position[2] + sz / 2],
  };
}

function containsXZ(box, x, z, margin = 0) {
  return x >= box.min[0] - margin && x <= box.max[0] + margin && z >= box.min[2] - margin && z <= box.max[2] + margin;
}

function surfaceAt(boxes, x, z, maxY) {
  let best = -Infinity;
  for (const box of boxes) {
    if (containsXZ(box, x, z) && box.max[1] <= maxY + HEIGHT_TOLERANCE_M && box.max[1] > best) best = box.max[1];
  }
  return best;
}

function ridesLift(waypoint) {
  const [x, y, z] = waypoint.position;
  return waypoint.wait_for_lift && containsXZ(liftLow, x, z) && Math.abs(y - liftLow.max[1]) <= LIFT_WAIT_TOLERANCE_M;
}

function checkRoute() {
  step('Route: Stand, Stufen, Lücken, Hindernisse');
  const route = meta.route;
  const radius = meta.character.radius_m;
  const height = meta.character.height_m;

  for (let index = 0; index < route.length - 1; index += 1) {
    const from = route[index];
    const to = route[index + 1];
    const label = `Abschnitt ${index}→${index + 1}`;
    const riding = ridesLift(from);
    const boxes = [...meta.colliders, riding ? liftHigh : liftLow];
    const startY = riding ? liftHigh.max[1] : from.position[1];
    const endY = to.position[1];
    const topY = Math.max(startY, endY);

    for (const [point, y, name] of [[from.position, startY, 'Start'], [to.position, endY, 'Ziel']]) {
      const ground = surfaceAt(boxes, point[0], point[2], y);
      if (Math.abs(ground - y) > HEIGHT_TOLERANCE_M) fail(`${label}: ${name} y ${y} steht nicht auf einer Fläche (darunter ${ground})`);
    }

    const rise = endY - startY;
    const allowedRise = to.jump ? MAX_RISE_PER_JUMP_M : MAX_STEP_WITHOUT_JUMP_M;
    if (rise > allowedRise + HEIGHT_TOLERANCE_M) fail(`${label}: Anstieg ${rise.toFixed(2)} m, erlaubt ${allowedRise} m (jump ${to.jump})`);

    const dx = to.position[0] - from.position[0];
    const dz = to.position[2] - from.position[2];
    const length = Math.hypot(dx, dz);
    const samples = Math.max(1, Math.ceil(length / SAMPLE_STEP_M));
    let gapStart = null;
    let longestGap = 0;
    for (let sample = 0; sample <= samples; sample += 1) {
      const t = sample / samples;
      const x = from.position[0] + dx * t;
      const z = from.position[2] + dz * t;
      const ground = surfaceAt(boxes, x, z, topY);
      const inGap = ground < Math.min(startY, endY) - MAX_STEP_WITHOUT_JUMP_M;
      if (inGap && gapStart === null) gapStart = t * length;
      if (!inGap && gapStart !== null) {
        longestGap = Math.max(longestGap, t * length - gapStart);
        gapStart = null;
      }
      const obstacle = boxes.find((box) => containsXZ(box, x, z, radius) && box.max[1] > topY + HEIGHT_TOLERANCE_M
        && box.min[1] < topY + height + (to.jump ? JUMP_HEIGHT_M : 0));
      if (obstacle) {
        fail(`${label}: Hindernis ${obstacle.id} bei x ${x.toFixed(1)} z ${z.toFixed(1)}`);
        break;
      }
    }
    if (gapStart !== null) longestGap = Math.max(longestGap, length - gapStart);
    if (longestGap > 0 && !to.jump) fail(`${label}: Lücke ${longestGap.toFixed(1)} m ohne Sprung`);
    if (longestGap > MAX_GAP_M) fail(`${label}: Lücke ${longestGap.toFixed(1)} m, erlaubt ${MAX_GAP_M} m`);
  }

  const last = route[route.length - 1].position;
  const finish = meta.finish;
  const inFinish = last.every((value, axis) => value >= finish.min[axis] && value <= finish.max[axis]);
  if (!inFinish) fail(`letzter Routenpunkt ${last.join(', ')} liegt nicht im Ziel ${finish.id}`);

  const collected = collectedAlongRoute();
  console.log(`  ${route.length} Wegpunkte, Ziel erreicht: ${inFinish ? 'ja' : 'nein'}, gesammelt: ${collected.length} (${collected.join(', ')}), nötig ${meta.required_collectibles}`);
  if (collected.length < meta.required_collectibles) fail(`Route sammelt ${collected.length} Kugeln, nötig ${meta.required_collectibles}`);
}

// Sammeln: Kapsel (Radius, Höhe der Figur) überlappt die Kugel mit radius_m.
function touches(feet, orb, reachY) {
  const horizontal = Math.hypot(orb.position[0] - feet[0], orb.position[2] - feet[2]);
  const withinY = orb.position[1] >= feet[1] - orb.radius_m && orb.position[1] <= reachY + meta.character.height_m + orb.radius_m;
  return horizontal <= meta.character.radius_m + orb.radius_m && withinY;
}

function collectedAlongRoute() {
  const found = new Set();
  meta.route.forEach((waypoint, index) => {
    const reachY = waypoint.position[1] + (waypoint.jump || index === 0 ? JUMP_HEIGHT_M : 0);
    for (const orb of meta.collectibles) if (touches(waypoint.position, orb, reachY)) found.add(orb.id);
  });
  return [...found].sort();
}

function checkCollectibleReach() {
  step('Kugeln: Reichweite vom höchsten Stand darunter');
  const boxes = [...meta.colliders, liftLow, liftHigh];
  const reach = meta.character.radius_m + meta.collectibles[0].radius_m;
  for (const orb of meta.collectibles) {
    const [x, y, z] = orb.position;
    let ground = -Infinity;
    let groundId = null;
    for (const box of boxes) {
      if (containsXZ(box, x, z, reach) && box.max[1] <= y + HEIGHT_TOLERANCE_M && box.max[1] > ground) {
        ground = box.max[1];
        groundId = box.id;
      }
    }
    const top = ground + JUMP_HEIGHT_M + meta.character.height_m + orb.radius_m;
    const ok = y <= top;
    console.log(`  ${orb.id}: Stand ${groundId} (y ${ground}), höchste Berührung ${top.toFixed(2)} m, Kugel ${y} m ${ok ? '' : '— NICHT ERREICHBAR'}`);
    if (!ok) fail(`${orb.id} ist von ${groundId} aus nicht erreichbar`);
  }
}

function checkBudget() {
  step('Paketgröße public/');
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else files.push({ path, size: statSync(path).size });
    }
  };
  walk(PUBLIC_DIR);
  const total = files.reduce((sum, file) => sum + file.size, 0);
  for (const file of files.sort((a, b) => b.size - a.size)) {
    console.log(`  ${(file.size / 1048576).toFixed(2).padStart(6)} MiB  ${relative(PUBLIC_DIR, file.path).replaceAll('\\', '/')}`);
  }
  console.log(`  gesamt ${(total / 1048576).toFixed(2)} MiB von ${BUDGET_BYTES / 1048576} MiB`);
  if (total > BUDGET_BYTES) fail(`public/ hat ${(total / 1048576).toFixed(2)} MiB, Grenze 20 MiB`);
}

function reportPlacedObjects() {
  const placedBlocks = scene.blocks.filter((block) => block.placed).length;
  console.log(`[check] platzierte Objekte: ${scene.instances.length + placedBlocks} (${scene.instances.length} Prefab-Instanzen, ${placedBlocks} Bauteile)`);
}
