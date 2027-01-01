import type { BodySpec, PhysicsSpec } from '../../../services/physics/physics-types';
import { record, validatePhysicsSpec } from '../../../services/physics/physics-validation';
import type { Level } from './level';

export interface PlatformerPhysicsProfile {
  readonly version: 1;
  readonly world: PhysicsSpec<2>;
  readonly art: readonly { readonly body: string; readonly sprite: string; readonly reaction?: string }[];
  readonly exit_sensors: readonly string[];
  readonly contact_sounds?:readonly {readonly material:string;readonly impact_sound_asset_id?:string;readonly slide_sound_asset_id?:string;readonly joint_sound_asset_id?:string}[];
}
export const TILE_METERS = .5;
const requireValid = (ok: unknown): void => { if (!ok) throw new Error('Invalid platformer physics profile'); };
export function platformerSpec(raw: unknown, level: Level): PhysicsSpec<2> {
  const p = record(raw, ['version','world','art','exit_sensors','contact_sounds'], 'platformer physics');
  requireValid(p['version'] === 1);
  const world = validatePhysicsSpec(p['world']);
  requireValid(world.gravity.x === 0 && world.gravity.y === 22);
  requireValid(level.tiles.every(row => row.every(t => t === 'air' || t === 'solid')));
  requireValid(level.critters.length === 0 && level.gates.length === 0);
  requireValid(world.bodies.every(b => b.kind !== 'kinematic' && ['circle','box'].includes(b.shape.kind) &&
    !b.id.startsWith('terrain_') && b.position.x >= 0 && b.position.x <= level.columns * TILE_METERS &&
    b.position.y >= 0 && b.position.y <= level.rows * TILE_METERS &&
    (!b.sensor || b.kind === 'static')));
  requireValid(!world.materials.some(m => m.id === 'platformer_terrain'));
  if(p['contact_sounds']!==undefined){
    const sounds=p['contact_sounds'];
    if(!Array.isArray(sounds)||sounds.length>16)throw new Error('Invalid contact sounds');
    const seen=new Set<string>(),keys=['impact_sound_asset_id','slide_sound_asset_id','joint_sound_asset_id'];
    for(const rawSound of sounds){
      const a=record(rawSound,['material',...keys],'contact sound');const m=a['material'];
      if(typeof m!=='string'||seen.has(m)||!(m==='platformer_terrain'||world.materials.some(v=>v.id===m))||!keys.some(k=>a[k]!==undefined)||!keys.every(k=>a[k]===undefined||typeof a[k]==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:mp3|wav|ogg|m4a)$/.test(a[k])&&(a[k] as string).length<=200))throw new Error('Invalid contact sound');
      seen.add(m);
    }
  }
  const art = p['art'];
  if (!Array.isArray(art) || art.length > 96) throw new Error('Invalid physics art');
  const ids = new Set<string>();
  for (const rawArt of art) {
    const a = record(rawArt, ['body','sprite','reaction'], 'physics art');
    const body = a['body'];
    if (typeof body !== 'string' || ids.has(body) || !world.bodies.some(b => b.id === body) ||
        typeof a['sprite'] !== 'string' || !a['sprite'] ||
        (a['reaction'] !== undefined && (typeof a['reaction'] !== 'string' || !a['reaction']))) throw new Error('Invalid art reference');
    ids.add(body);
  }
  requireValid(world.bodies.every(b => ids.has(b.id) || (b.kind === 'static' && b.sensor && b.collision?.mask === 0)));
  const sensors = p['exit_sensors'];
  requireValid(Array.isArray(sensors) && sensors.length >= 1 && sensors.length <= 8 && new Set(sensors).size === sensors.length &&
    sensors.every(s => world.bodies.some(b => b.id === s && b.sensor && b.collision?.mask !== 0) && ids.has(s)));
  requireValid(world.bodies.some(b => b.kind === 'dynamic'));
  // Greedy rectangles follow the actual legacy tile collision geometry, not an image.
  const used = new Set<number>();
  const terrain: BodySpec<2>[] = [];
  const solid = (x:number,y:number) => level.tiles[y]?.[x] === 'solid' && !used.has(y*level.columns+x);
  for (let y=0;y<level.rows;y++) for(let x=0;x<level.columns;x++) {
    if (!solid(x,y)) continue;
    let w=1,h=1;
    while(w<200 && solid(x+w,y)) w++;
    while(h<200 && Array.from({length:w},(_,i)=>solid(x+i,y+h)).every(Boolean)) h++;
    for(let j=0;j<h;j++) for(let i=0;i<w;i++) used.add((y+j)*level.columns+x+i);
    terrain.push({id:'terrain_'+x+'_'+y, kind:'static', position:{x:(x+w/2)*TILE_METERS,y:(y+h/2)*TILE_METERS},
      rotation:0, shape:{kind:'box',half:{x:w*TILE_METERS/2,y:h*TILE_METERS/2}},material:'platformer_terrain'});
  }
  return validatePhysicsSpec({...world, bodies:[...world.bodies,...terrain],
    materials:[...world.materials,{id:'platformer_terrain',density:1,friction:.8,restitution:0}]});
}
