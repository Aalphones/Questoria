export type Vec = [number, number, number];
export interface Box {
  min: Vec;
  max: Vec;
  id: string;
}
export interface Meta {
  spawn: { position: Vec; yaw_deg: number };
  colliders: Box[];
  static_mesh_names: string[];
  collectibles: { position: Vec; id: string; radius_m: number }[];
  required_collectibles: number;
  checkpoints: { position: Vec }[];
  route: { position: Vec; jump: boolean; wait_for_lift: boolean }[];
  finish: Box;
  kill_y: number;
  moving_platform: { mesh_name: string; size: Vec; from: Vec; to: Vec; period_s: number };
  character: {
    asset: string;
    scale: number;
    height_m: number;
    radius_m: number;
    clips: Record<'idle' | 'run' | 'jump' | 'land', string>;
  };
  environment: {
    file: string;
    intensity: number;
    baked_static_intensity: number;
    reflective_materials: string[];
  };
  lightmap: { file: string; intensity: number; uv_set: number };
  sun: { direction: Vec; intensity: number; color: Vec };
  atmosphere: {
    fog_density: number;
    horizon_color: Vec;
    bloom: { threshold: number; strength: number };
  };
  prefabs: { house_a: string };
  iso: {
    origin: Vec;
    cell_m: number;
    cols: number;
    rows: number;
    blocked_cells: [number, number][];
    ghost: { footprint_cells: [number, number] };
  };
}
export interface Options {
  lighting: 'baked' | 'dynamic';
  view: 'game' | 'iso';
  quality: 'tablet' | 'standard';
}
export interface CameraPose {
  eye: Vec;
  target: Vec;
  width?: number;
}
export type Cue = 'collect' | 'land' | 'jump' | 'finish';
export interface Frame {
  position: Vec;
  yaw: number;
  animation: keyof Meta['character']['clips'];
  lift: Vec;
  collected: Set<string>;
  events: Cue[];
  camera: CameraPose;
  ghost: { position: Vec; valid: boolean } | null;
  buildings: Vec[];
}
export interface Renderer {
  readonly version: string;
  init(canvas: HTMLCanvasElement, meta: Meta, opts: Options): void;
  load(onProgress: (fraction: number) => void): Promise<void>;
  setLighting(mode: Options['lighting']): void;
  setView(view: Options['view']): void;
  setQuality(quality: Options['quality']): void;
  syncFrame(state: Frame): void;
  pickGround(clientX: number, clientY: number): Vec | null;
  stats(): { drawCalls: number; triangles: number };
  resize(): void;
  render(): void;
  dispose(): void;
}
