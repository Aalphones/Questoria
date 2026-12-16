import {
  ACESFilmicToneMapping,
  AnimationMixer,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FogExp2,
  Group,
  HalfFloatType,
  LinearSRGBColorSpace,
  LoopOnce,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PMREMGenerator,
  Raycaster,
  REVISION,
  Scene,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type AnimationAction,
  type Material,
  type Object3D,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Frame, Meta, Options, Renderer } from "../core/renderer.ts";

function meshes(root: Object3D): Mesh[] {
  const result: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) result.push(object);
  });
  return result;
}

function materials(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function create(
  canvas: HTMLCanvasElement,
  meta: Meta,
  opts: Options,
): Omit<Renderer, "init" | "version"> {
  const context = canvas.getContext("webgl2");
  if (!context) throw Error("Kanalhof braucht WebGL 2");
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.info.autoReset = false;
  const scene = new Scene();
  const world = new Group();
  scene.add(world);
  const sunShot = new URLSearchParams(location.search).get("shot") === "sun";
  world.visible = !sunShot;

  const perspective = new PerspectiveCamera(
    (1.05 * 180) / Math.PI,
    1,
    0.05,
    600,
  );
  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0.05, 600);
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, { type: HalfFloatType }),
  );
  const renderPass = new RenderPass(scene, perspective);
  const { atmosphere, environment, lightmap } = meta;
  // Das Fixture enthält radius, auch wenn der gemeinsame Meta-Typ nur Babylons Werte kennt.
  const bloomSettings: Meta["atmosphere"]["bloom"] & { radius?: number } =
    atmosphere.bloom;
  const bloom = new UnrealBloomPass(
    new Vector2(1, 1),
    bloomSettings.strength,
    bloomSettings.radius ?? 0.4,
    bloomSettings.threshold,
  );
  const output = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(output);
  // Das Target hält lineares Licht samt Nebel. Erst der OutputPass wendet ACES und sRGB an.
  const fog = new FogExp2(
    new Color().setRGB(...atmosphere.horizon_color, LinearSRGBColorSpace),
    atmosphere.fog_density,
  );
  const sun = new DirectionalLight(
    new Color().setRGB(...meta.sun.color, LinearSRGBColorSpace),
    meta.sun.intensity,
  );
  sun.position.set(...meta.sun.direction).multiplyScalar(-55);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -29,
    right: 29,
    top: 29,
    bottom: -29,
    near: 1,
    far: 110,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.02;
  world.add(sun);

  let quality = opts.quality;
  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(devicePixelRatio, quality === "tablet" ? 1.25 : 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    perspective.aspect = width / height;
    perspective.updateProjectionMatrix();
  }

  function setQuality(value: Options["quality"]): void {
    quality = value;
    const standard = quality === "standard";
    const samples = standard ? 4 : 0;
    for (const target of [composer.readBuffer, composer.writeBuffer]) {
      if (target.samples === samples) continue;
      target.dispose();
      target.samples = samples;
    }
    sun.shadow.mapSize.setScalar(standard ? 2048 : 1024);
    bloom.enabled = standard;
    resize();
  }

  function setView(view: Options["view"]): void {
    scene.fog = view === "iso" ? null : fog;
  }

  const robot = new Group();
  const ghost = new Group();
  const houses = new Group();
  const effects = new Group();
  world.add(robot, ghost, houses, effects);
  const tint = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const sparkMaterial = new MeshBasicMaterial({
    color: new Color(2, 0.7, 0.08),
  });
  const sparkGeometry = new BoxGeometry(0.09, 0.09, 0.09);
  const staticMeshes = new Set<Mesh>();
  const movingMeshes = new Set<Mesh>();
  const drawableMeshes: Mesh[] = [];
  const geometries = new Set<BufferGeometry>([sparkGeometry]);
  const ownedMaterials = new Set<Material>([tint, sparkMaterial]);
  const textures = new Set<Texture>();
  const skeletons = new Set<Skeleton>();
  const orbs = new Map<string, { node: Object3D; scale: Vector3 }>();
  let prefab: Object3D;
  let lift: Object3D;
  let mixer: AnimationMixer | undefined;
  let modelRoot: Object3D | undefined;
  let current: AnimationAction | undefined;
  let map: Texture | null = null;
  let environmentTarget: WebGLRenderTarget | undefined;
  const actions = new Map<string, AnimationAction>();
  let lighting = opts.lighting;

  function track(parts: Mesh[]): void {
    for (const mesh of parts) {
      geometries.add(mesh.geometry);
      if (mesh instanceof SkinnedMesh) skeletons.add(mesh.skeleton);
      for (const material of materials(mesh)) {
        ownedMaterials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof Texture) textures.add(value);
        }
      }
    }
  }

  function light(mesh: Mesh): void {
    const baked = lighting === "baked";
    const mapped = baked && staticMeshes.has(mesh);
    for (const material of materials(mesh)) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      const nextMap = mapped ? map : null;
      if (material.lightMap !== nextMap) {
        material.lightMap = nextMap;
        material.needsUpdate = true;
      }
      material.lightMapIntensity = lightmap.intensity * Math.PI;
      material.envMapIntensity =
        mapped && !environment.reflective_materials.includes(material.name)
          ? environment.baked_static_intensity
          : environment.intensity;
    }
    mesh.castShadow = !baked || movingMeshes.has(mesh);
    mesh.receiveShadow = !baked || mapped;
  }

  function setLighting(value: Options["lighting"]): void {
    lighting = value;
    for (const mesh of drawableMeshes) light(mesh);
    for (const mesh of meshes(houses)) light(mesh);
  }

  async function load(progress: (fraction: number) => void): Promise<void> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const fixture = (await loader.loadAsync("fixture/fixture.glb")).scene;
    world.add(fixture);
    const fixtureMeshes = meshes(fixture);
    track(fixtureMeshes);
    function node(name: string): Object3D {
      const found = fixture.getObjectByName(name);
      if (!found) throw Error("GLB-Knoten fehlt: " + name);
      return found;
    }
    progress(0.5);
    const model = await loader.loadAsync(meta.character.asset);
    modelRoot = model.scene;
    robot.add(modelRoot);
    modelRoot.scale.multiplyScalar(meta.character.scale);
    mixer = new AnimationMixer(modelRoot);
    for (const clip of model.animations)
      actions.set(clip.name, mixer.clipAction(clip));
    const playerMeshes = meshes(modelRoot);
    track(playerMeshes);
    lift = node(meta.moving_platform.mesh_name);
    for (const mesh of [...playerMeshes, ...meshes(lift)])
      movingMeshes.add(mesh);
    for (const { id } of meta.collectibles) {
      const orb = node(id);
      orbs.set(id, { node: orb, scale: orb.scale.clone() });
    }
    const template = node(meta.prefabs.house_a);
    template.removeFromParent();
    template.position.set(0, 0, 0);
    prefab = template;
    const preview = template.clone();
    for (const mesh of meshes(preview)) mesh.material = tint;
    ghost.add(preview);
    ghost.visible = false;

    // Ein glTF-Material kann auch von bewegten Meshes ohne UV2 benutzt werden.
    const copies = new Map<Material, Material>();
    function bakedCopy(material: Material): Material {
      const existing = copies.get(material);
      if (existing) return existing;
      const copy = material.clone();
      copies.set(material, copy);
      ownedMaterials.add(copy);
      return copy;
    }
    for (const name of meta.static_mesh_names) {
      for (const mesh of meshes(node(name))) staticMeshes.add(mesh);
    }
    for (const mesh of staticMeshes) {
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(bakedCopy)
        : bakedCopy(mesh.material);
    }
    const templateMeshes = new Set(meshes(template));
    drawableMeshes.push(
      ...fixtureMeshes.filter((mesh) => !templateMeshes.has(mesh)),
      ...playerMeshes,
    );

    map = await new TextureLoader().loadAsync(lightmap.file);
    textures.add(map);
    map.colorSpace = SRGBColorSpace;
    map.flipY = false;
    map.channel = lightmap.uv_set;
    const sky = await new HDRLoader().loadAsync(environment.file);
    textures.add(sky);
    sky.mapping = EquirectangularReflectionMapping;
    scene.background = sky;
    const pmrem = new PMREMGenerator(renderer);
    try {
      environmentTarget = pmrem.fromEquirectangular(sky);
      scene.environment = environmentTarget.texture;
    } finally {
      pmrem.dispose();
    }
    // Bei implizitem scene.environment verwendet Three den Szenenfaktor.
    // Die explizite PMREM-Textur aktiviert envMapIntensity je Material.
    for (const material of ownedMaterials) {
      if (material instanceof MeshStandardMaterial)
        material.envMap = scene.environment;
    }
    setView(opts.view);
    setQuality(opts.quality);
    setLighting(opts.lighting);
    progress(0.85);
    await renderer.compileAsync(scene, perspective);
    progress(1);
  }

  const sparks: { mesh: Mesh; velocity: Vector3; age: number }[] = [];
  const origin = new Vector3();
  function burst(orb: Object3D): void {
    orb.getWorldPosition(origin);
    for (let index = 0; index < 10; index++) {
      const mesh = new Mesh(sparkGeometry, sparkMaterial);
      mesh.position.copy(origin);
      effects.add(mesh);
      const velocity = new Vector3(
        Math.sin(index * 2.4) * 2,
        1 + index / 4,
        Math.cos(index * 2.4) * 2,
      );
      sparks.push({ mesh, velocity, age: 0 });
    }
  }

  let last = performance.now();
  function syncFrame(frame: Frame): void {
    const now = performance.now();
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    const { eye, target, width } = frame.camera;
    const camera = width === undefined ? perspective : ortho;
    if (width !== undefined) {
      const aspect = perspective.aspect;
      const span = width > 36 ? Math.max(width, 44 * aspect) : width;
      ortho.right = span / 2;
      ortho.left = -ortho.right;
      ortho.top = span / (2 * aspect);
      ortho.bottom = -ortho.top;
      ortho.updateProjectionMatrix();
    }
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    renderPass.camera = camera;

    robot.position.set(...frame.position);
    robot.rotation.y = frame.yaw + Math.PI;
    const next = actions.get(meta.character.clips[frame.animation]);
    if (next && next !== current) {
      next.reset().setEffectiveWeight(1).play();
      if (frame.animation === "jump") {
        next.setLoop(LoopOnce, 1);
        next.clampWhenFinished = true;
      }
      if (current) next.crossFadeFrom(current, 0.15, false);
      current = next;
    }
    mixer?.update(seconds);
    lift.position.set(...frame.lift);
    for (const [id, { node, scale }] of orbs) {
      const taken = frame.collected.has(id);
      if (taken && node.visible && frame.events.includes("collect"))
        burst(node);
      const fraction = taken
        ? Math.max(0, node.scale.x / scale.x - seconds * 6)
        : 1;
      node.scale.copy(scale).multiplyScalar(fraction);
      node.rotateY(seconds * 2);
      node.visible = fraction > 0;
    }
    for (let index = sparks.length - 1; index >= 0; index--) {
      const spark = sparks[index];
      if (!spark) continue;
      spark.age += seconds;
      spark.velocity.y -= 9 * seconds;
      spark.mesh.position.addScaledVector(spark.velocity, seconds);
      spark.mesh.scale.setScalar(Math.max(0, 1 - spark.age * 2));
      if (spark.age >= 0.5) {
        effects.remove(spark.mesh);
        sparks.splice(index, 1);
      }
    }
    ghost.visible = frame.ghost !== null;
    if (frame.ghost) {
      ghost.position.set(...frame.ghost.position);
      tint.color.setHex(frame.ghost.valid ? 0x00ff00 : 0xff0000);
    }
    houses.children
      .slice(frame.buildings.length)
      .forEach((house) => house.removeFromParent());
    for (const position of frame.buildings.slice(houses.children.length)) {
      const house = prefab.clone();
      house.position.set(...position);
      for (const mesh of meshes(house)) light(mesh);
      houses.add(house);
    }
  }

  const ray = new Raycaster();
  const pointer = new Vector2();
  const ground = new Plane(new Vector3(0, 1, 0));
  const intersection = new Vector3();
  return {
    load,
    setLighting,
    setView,
    setQuality,
    resize,
    syncFrame,
    pickGround(clientX, clientY) {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      pointer.set(
        (2 * (clientX - left)) / width - 1,
        1 - (2 * (clientY - top)) / height,
      );
      ray.setFromCamera(pointer, renderPass.camera);
      const hit = ray.ray.intersectPlane(ground, intersection);
      return hit ? [hit.x, 0, hit.z] : null;
    },
    render() {
      renderer.info.reset();
      composer.render();
    },
    stats() {
      return {
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
    },
    dispose() {
      mixer?.stopAllAction();
      if (modelRoot) mixer?.uncacheRoot(modelRoot);
      for (const skeleton of skeletons) skeleton.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of ownedMaterials) material.dispose();
      const bitmaps = new Set<ImageBitmap>();
      for (const texture of textures) {
        if (texture.image instanceof ImageBitmap) bitmaps.add(texture.image);
        texture.dispose();
      }
      for (const bitmap of bitmaps) bitmap.close();
      environmentTarget?.dispose();
      sun.shadow.dispose();
      renderPass.dispose();
      bloom.dispose();
      output.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}

export function three(): Renderer {
  let world: ReturnType<typeof create>;
  return {
    version: "0." + REVISION + ".0",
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
