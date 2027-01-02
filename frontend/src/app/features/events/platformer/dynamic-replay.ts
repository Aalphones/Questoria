import { MAX_STICK_QUANTUM } from '../../../services/physics/attachment';

export type Push = readonly [tick:number, body:string, axis:-1|1|2, strength:number, x:number, y:number];
export interface PlatformerReplay { version:1; hash:string; ticks:number; pushes:Push[] }
export const MAX_PLATFORMER_TICKS = 54000;
export const MAX_PUSHES = 1000;
export const MAX_V2_INPUTS = 4000;
export const MAX_V2_MODES = 9;
export const MAX_V2_FLAGS = 7;
/** Eingabeänderung: Tick, quantisierte Achsen, beobachteter Modus, gehaltene Aktionen. */
export type V2InputEvent = readonly [tick:number, qx:number, qy:number, mode:number, flags:number];
export interface PlatformerReplayV2 { version:2; hash:string; ticks:number; start:readonly [number,number]; inputs:V2InputEvent[] }
export type AnyPlatformerReplay = PlatformerReplay | PlatformerReplayV2;

const HASH = /^[a-f0-9]{64}$/;
function fail(): never { throw new Error('Invalid platformer replay'); }

export function decodePlatformerReplay(value:unknown):AnyPlatformerReplay {
  if(typeof value !== 'string' || value.length > 96000) fail();
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { fail(); }
  const version = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>)['version'] : undefined;
  if (version === 2) return decodePlatformerReplayV2(parsed);
  return decodeV1(parsed);
}

function decodeV1(parsed: unknown): PlatformerReplay {
  const r = parsed as PlatformerReplay;
  if (!r || Object.keys(r).sort().join(',') !== 'hash,pushes,ticks,version' || r.version!==1 ||
      typeof r.hash !== 'string' || !HASH.test(r.hash) ||
      !Number.isInteger(r.ticks) || r.ticks<0 || r.ticks>MAX_PLATFORMER_TICKS ||
      !Array.isArray(r.pushes) || r.pushes.length>MAX_PUSHES) fail();
  let last=-1;
  for(const a of r.pushes){
    if(!Array.isArray(a)||a.length!==6||!Number.isInteger(a[0])||a[0]<=last||a[0]>=r.ticks||a[0]%3!==0||
      typeof a[1]!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(a[1])||
      ![-1,1,2].includes(a[2])||!Number.isInteger(a[3])||a[3]<1||a[3]>100||
      !a.slice(4).every(n=>Number.isInteger(n)&&Math.abs(n as number)<=512000)) fail();
    last=a[0];
  }
  if(r.pushes.length===MAX_PUSHES&&last+1!==r.ticks) fail();
  return r;
}

export function decodePlatformerReplayV2(value:unknown): PlatformerReplayV2 {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
  const r = value as Record<string, unknown>;
  if (Object.keys(r).sort().join(',') !== 'hash,inputs,start,ticks,version' || r['version'] !== 2 ||
      typeof r['hash'] !== 'string' || !HASH.test(r['hash']) ||
      !Number.isInteger(r['ticks']) || (r['ticks'] as number) < 0 || (r['ticks'] as number) > MAX_PLATFORMER_TICKS) fail();
  const rawStart = r['start'];
  if (!Array.isArray(rawStart) || rawStart.length !== 2) fail();
  const startList = rawStart as unknown[];
  const startX = startList[0];
  const startY = startList[1];
  if (typeof startX !== 'number' || typeof startY !== 'number' || !Number.isInteger(startX) || !Number.isInteger(startY) ||
      startX < 0 || startX > 159 || startY < 0 || startY > 39) fail();
  const rawInputs = r['inputs'];
  if (!Array.isArray(rawInputs) || rawInputs.length > MAX_V2_INPUTS) fail();
  const inputList = rawInputs as unknown[];
  const ticks = r['ticks'] as number;
  let last = 0;
  for (const item of inputList) {
    if (!Array.isArray(item) || item.length !== 5 || !item.every((n: unknown) => typeof n === 'number' && Number.isInteger(n))) fail();
    const values = item as number[];
    const tick = values[0];
    const qx = values[1];
    const qy = values[2];
    const mode = values[3];
    const flags = values[4];
    if (tick === undefined || qx === undefined || qy === undefined || mode === undefined || flags === undefined ||
        tick <= last || tick > ticks ||
        Math.abs(qx) > MAX_STICK_QUANTUM || Math.abs(qy) > MAX_STICK_QUANTUM ||
        mode < 0 || mode >= MAX_V2_MODES || flags < 0 || flags > MAX_V2_FLAGS) fail();
    last = tick;
  }
  return {
    version: 2, hash: r['hash'] as string, ticks,
    start: [startX, startY], inputs: inputList as V2InputEvent[],
  };
}
