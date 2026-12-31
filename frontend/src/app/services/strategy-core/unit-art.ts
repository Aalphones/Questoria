export type Facing='left'|'right';
export type UnitMotion='idle'|'run'|'attack'|'cast'|'death';
export interface UnitFrames {
  frame_ticks:number;
  idle?:Partial<Record<Facing,readonly string[]>>;run?:Partial<Record<Facing,readonly string[]>>;
  attack?:Partial<Record<Facing,readonly string[]>>;cast?:Partial<Record<Facing,readonly string[]>>;death?:Partial<Record<Facing,readonly string[]>>;
}
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const image=(x:unknown)=>typeof x==='string'&&x.length<=200&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g|avif)$/i.test(x);
export function isUnitFrames(raw:unknown):raw is UnitFrames|undefined{
  if(raw===undefined)return true;if(!object(raw)||typeof raw['frame_ticks']!=='number'||!Number.isInteger(raw['frame_ticks'])||raw['frame_ticks']<1||raw['frame_ticks']>20)return false;
  const motions=Object.entries(raw).filter(([k])=>k!=='frame_ticks');return motions.length>0&&motions.every(([k,v])=>['idle','run','attack','cast','death'].includes(k)&&object(v)&&Object.keys(v).length>0&&Object.entries(v).every(([f,frames])=>['left','right'].includes(f)&&Array.isArray(frames)&&frames.length>=1&&frames.length<=16&&frames.every(image)));
}
