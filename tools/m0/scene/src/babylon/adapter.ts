import {
  AnimationGroup,
  Camera,
  Color3,
  DefaultRenderingPipeline,
  DirectionalLight,
  Engine,
  FreeCamera,
  HDRCubeTexture,
  HemisphericLight,
  ImageProcessingConfiguration,
  ImportMeshAsync,
  Light,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Plane,
  Scene,
  SceneInstrumentation,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  type AbstractMesh,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import url from '@babylonjs/core/assets/meshopt/meshopt_decoder.js?url';
import type { Frame, Meta, Options, Renderer, Vec } from '../core/renderer.ts';

MeshoptCompression.Configuration = { decoder: { url } };

function create(canvas: HTMLCanvasElement, meta: Meta, opts: Options) {
  const engine = new Engine(canvas, false, {
    disableWebGL2Support: false,
    doNotHandleContextLost: true,
  });
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const instrument = new SceneInstrumentation(scene);
  const camera = new FreeCamera('view', new Vector3(0, 2, 8), scene);
  camera.minZ = 0.05;
  camera.maxZ = 600;
  camera.fov = 1.05;
  const { environment, atmosphere, lightmap } = meta;
  const hdr = new HDRCubeTexture(environment.file, scene, 256);
  scene.environmentTexture = hdr;
  const sky = scene.createDefaultSkybox(hdr, true, 500);
  // Die Skybox besitzt eine eigene Texturkopie. Erst danach die Umgebung drehen.
  hdr.rotationY = -Math.PI / 2;
  if (sky) {
    sky.applyFog = false;
    sky.rotation.y = hdr.rotationY;
    if (new URLSearchParams(location.search).get('shot') === 'sun') {
      sky.layerMask = camera.layerMask = 0x10000000;
    }
  }
  scene.fogDensity = atmosphere.fog_density;
  scene.fogColor = new Color3(...atmosphere.horizon_color);
  const map = new Texture(lightmap.file, scene, false, false);
  map.gammaSpace = true;
  map.coordinatesIndex = lightmap.uv_set;
  map.level = lightmap.intensity;
  const fill = new HemisphericLight('lightmap', Vector3.Up(), scene);
  fill.diffuse = fill.specular = fill.groundColor = Color3.Black();
  fill.lightmapMode = Light.LIGHTMAP_SPECULAR;
  const sun = new DirectionalLight('sun', new Vector3(...meta.sun.direction), scene);
  sun.diffuse = new Color3(...meta.sun.color);
  sun.intensity = meta.sun.intensity;
  sun.position = sun.direction.scale(-55);
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 110;
  sun.shadowFrustumSize = 58;
  const shadow = new ShadowGenerator(1024, sun);
  shadow.usePercentageCloserFiltering = true;
  const pipeline = new DefaultRenderingPipeline('hdr', true, scene, [camera]);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType =
    ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.bloomThreshold = atmosphere.bloom.threshold;
  pipeline.bloomWeight = atmosphere.bloom.strength;
  pipeline.bloomKernel = 64;
  let quality = opts.quality;
  function resize(): void {
    engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio, quality === 'tablet' ? 1.25 : 2));
    engine.resize();
  }
  function setQuality(value: Options['quality']): void {
    quality = value;
    const standard = value === 'standard';
    shadow.mapSize = standard ? 2048 : 1024;
    pipeline.bloomEnabled = standard;
    pipeline.samples = standard ? 4 : 1;
    resize();
  }
  function setView(view: Options['view']): void {
    scene.fogMode = view === 'iso' ? Scene.FOGMODE_NONE : Scene.FOGMODE_EXP2;
  }
  const statics = new Set<AbstractMesh>();
  const moving = new Set<AbstractMesh>();
  const meshes: AbstractMesh[] = [];
  let lighting = opts.lighting;
  function setLighting(value: Options['lighting']): void {
    lighting = value;
    const baked = value === 'baked';
    fill.setEnabled(baked);
    for (const mesh of meshes) {
      const material = mesh.material;
      if (material instanceof PBRMaterial) {
        const mapped = baked && statics.has(mesh);
        material.lightmapTexture = mapped ? map : null;
        material.useLightmapAsShadowmap = false;
        material.environmentIntensity =
          mapped && !environment.reflective_materials.includes(material.name)
            ? environment.baked_static_intensity
            : environment.intensity;
      }
      mesh.receiveShadows = !baked || statics.has(mesh);
      shadow.removeShadowCaster(mesh, false);
      if (!baked || moving.has(mesh)) shadow.addShadowCaster(mesh, false);
    }
  }

  const robot = new TransformNode('player', scene);
  const ghost = new TransformNode('ghost', scene);
  const tint = new StandardMaterial('preview', scene);
  tint.disableLighting = true;
  tint.alpha = 0.48;
  const templates: Mesh[] = [];
  const houses: TransformNode[] = [];
  const groups = new Map<string, AnimationGroup>();
  let current: AnimationGroup | undefined, previous: AnimationGroup | undefined;
  let blend = 0;
  function animate(slot: Frame['animation'], seconds: number): void {
    const next = groups.get(meta.character.clips[slot]);
    if (next && next !== current) {
      previous?.stop();
      previous = current;
      current = next;
      next.start(slot !== 'jump');
      blend = previous ? 0 : 1;
    }
    blend = Math.min(1, blend + seconds / 0.15);
    current?.setWeightForAllAnimatables(blend);
    previous?.setWeightForAllAnimatables(1 - blend);
    if (blend === 1) {
      previous?.stop();
      previous = undefined;
    }
  }

  function node(name: string): TransformNode {
    const result = scene.getTransformNodeByName(name) ?? scene.getMeshByName(name);
    if (!result) throw new Error('GLB-Knoten fehlt: ' + name);
    return result;
  }
  function parts(root: TransformNode): AbstractMesh[] {
    return root instanceof Mesh ? [root, ...root.getChildMeshes()] : root.getChildMeshes();
  }
  const orbs = new Map<string, TransformNode>();
  let lift: TransformNode;
  async function load(progress: (fraction: number) => void): Promise<void> {
    const fixture = await ImportMeshAsync('fixture/fixture.glb', scene);
    progress(0.5);
    const model = await ImportMeshAsync(meta.character.asset, scene);
    const root = model.meshes[0];
    if (!root) throw new Error('Figur fehlt');
    root.parent = robot;
    root.scaling.scaleInPlace(meta.character.scale);
    for (const group of model.animationGroups) {
      group.stop();
      groups.set(group.name, group);
    }
    lift = node(meta.moving_platform.mesh_name);
    for (const item of meta.collectibles) orbs.set(item.id, node(item.id));
    const building = new URLSearchParams(location.search).get('building');
    let prefab = node(meta.prefabs.house_a);
    if (building !== null) {
      if (!/^[a-zA-Z0-9_-]+\.glb$/.test(building)) throw new Error('Ungültiger Gebäudedateiname');
      prefab.setEnabled(false);
      const generated = await ImportMeshAsync('generated/' + building, scene);
      const root = generated.meshes[0];
      if (!root) throw new Error('Gebäude fehlt');
      prefab = root;
    }
    prefab.setEnabled(false);
    for (const mesh of parts(prefab))
      if (mesh instanceof Mesh && mesh.name !== 'collider' && mesh.getTotalVertices() > 0) {
        templates.push(mesh);
        const copy = mesh.clone('preview', ghost, true);
        copy.position.setAll(0);
        copy.material = tint;
        copy.setEnabled(true);
      }
    ghost.setEnabled(false);
    for (const name of meta.static_mesh_names)
      for (const mesh of parts(node(name))) statics.add(mesh);
    fill.includedOnlyMeshes = [...statics];
    // glTF kann dasselbe Material an Bake-Geometrie und bewegte Teile hängen.
    const bakedMaterials = new Map<PBRMaterial, PBRMaterial>();
    for (const mesh of statics)
      if (mesh.material instanceof PBRMaterial) {
        const original = mesh.material;
        const copy = bakedMaterials.get(original) ?? original.clone(original.name);
        if (copy) {
          bakedMaterials.set(original, copy);
          mesh.material = copy;
        }
      }
    for (const mesh of [...model.meshes, ...parts(lift)]) moving.add(mesh);
    meshes.push(
      ...[...fixture.meshes, ...model.meshes].filter(
        (m) => m.getTotalVertices() > 0 && m.isEnabled(),
      ),
    );
    setView(opts.view);
    setQuality(opts.quality);
    setLighting(opts.lighting);
    progress(0.85);
    await scene.whenReadyAsync();
    progress(1);
  }

  function build(position: Vec): void {
    const house = new TransformNode('house', scene);
    house.position.set(...position);
    for (const template of templates) {
      const part = template.createInstance('wall');
      part.parent = house;
      part.position.setAll(0);
      part.setEnabled(true);
      meshes.push(part);
      if (lighting === 'dynamic') shadow.addShadowCaster(part, false);
    }
    houses.push(house);
  }

  const sparkMaterial = new StandardMaterial('spark', scene);
  sparkMaterial.emissiveColor = new Color3(1, 0.55, 0.08);
  const sparks: { mesh: Mesh; speed: Vector3; age: number }[] = [];
  function burst(position: Vector3): void {
    for (let i = 0; i < 10; i++) {
      const mesh = MeshBuilder.CreateBox('spark', { size: 0.09 }, scene);
      mesh.material = sparkMaterial;
      mesh.position.copyFrom(position);
      sparks.push({
        mesh,
        speed: new Vector3(Math.sin(i * 2.4) * 2, 1 + i / 4, Math.cos(i * 2.4) * 2),
        age: 0,
      });
    }
  }
  let last = performance.now();
  function syncFrame(frame: Frame): void {
    const now = performance.now(),
      seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    const { eye, target, width } = frame.camera;
    camera.position.set(...eye);
    camera.setTarget(new Vector3(...target));
    camera.mode = width ? Camera.ORTHOGRAPHIC_CAMERA : Camera.PERSPECTIVE_CAMERA;
    if (width) {
      const span = width > 36 ? Math.max(width, 44 * engine.getAspectRatio(camera)) : width;
      camera.orthoRight = span / 2;
      camera.orthoLeft = -span / 2;
      camera.orthoTop = span / 2 / engine.getAspectRatio(camera);
      camera.orthoBottom = -camera.orthoTop;
    }
    robot.position.set(...frame.position);
    robot.rotation.y = frame.yaw + Math.PI;
    animate(frame.animation, seconds);
    lift.position.set(...frame.lift);
    for (const [id, orb] of orbs) {
      const taken = frame.collected.has(id);
      if (taken && orb.isEnabled() && frame.events.includes('collect')) burst(orb.position);
      orb.rotate(Vector3.Up(), seconds * 2);
      orb.scaling.setAll(taken ? Math.max(0, orb.scaling.x - seconds * 6) : 1);
      orb.setEnabled(orb.scaling.x > 0);
    }
    for (const spark of [...sparks]) {
      spark.age += seconds;
      spark.speed.y -= 9 * seconds;
      spark.mesh.position.addInPlace(spark.speed.scale(seconds));
      spark.mesh.scaling.setAll(Math.max(0, 1 - spark.age * 2));
      if (spark.age >= 0.5) {
        spark.mesh.dispose();
        sparks.splice(sparks.indexOf(spark), 1);
      }
    }
    ghost.setEnabled(!!frame.ghost);
    if (frame.ghost) {
      ghost.position.set(...frame.ghost.position);
      tint.emissiveColor = frame.ghost.valid ? Color3.Green() : Color3.Red();
    }
    while (houses.length > frame.buildings.length) {
      const house = houses.pop();
      for (const mesh of house?.getChildMeshes() ?? []) {
        shadow.removeShadowCaster(mesh, false);
        meshes.splice(meshes.indexOf(mesh), 1);
      }
      house?.dispose();
    }
    for (const position of frame.buildings.slice(houses.length)) build(position);
  }
  return {
    load,
    setLighting,
    setQuality,
    setView,
    resize,
    syncFrame,
    pickGround(x: number, y: number): Vec | null {
      const ray = scene.createPickingRay(x, y, Matrix.Identity(), camera);
      const t = ray.intersectsPlane(new Plane(0, 1, 0, 0));
      if (t === null || t < 0) return null;
      const hit = ray.origin.add(ray.direction.scale(t));
      return [hit.x, 0, hit.z];
    },
    render(): void {
      engine.beginFrame();
      scene.render();
      engine.endFrame();
    },
    stats() {
      return {
        drawCalls: instrument.drawCallsCounter.current,
        triangles: scene.getActiveIndices() / 3,
      };
    },
    dispose(): void {
      instrument.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}

export function babylon(): Renderer {
  let world: ReturnType<typeof create>;
  return {
    version: Engine.Version,
    init(canvas, meta, opts) {
      world = create(canvas, meta, opts);
    },
    load: (progress) => world.load(progress),
    setLighting: (value) => world.setLighting(value),
    setView: (value) => world.setView(value),
    setQuality: (value) => world.setQuality(value),
    syncFrame: (frame) => world.syncFrame(frame),
    pickGround: (x, y) => world.pickGround(x, y),
    stats: () => world.stats(),
    resize: () => world.resize(),
    render: () => world.render(),
    dispose: () => world.dispose(),
  };
}
