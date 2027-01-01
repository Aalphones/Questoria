export type Push = readonly [tick:number, body:string, axis:-1|1|2, strength:number, x:number, y:number];
export interface PlatformerReplay { version:1; hash:string; ticks:number; pushes:Push[] }
export const MAX_PLATFORMER_TICKS = 54000;
export const MAX_PUSHES = 1000;
export function decodePlatformerReplay(value:unknown):PlatformerReplay {
  if(typeof value !== 'string' || value.length > 96000) throw new Error('Invalid platformer replay');
  const r = JSON.parse(value) as PlatformerReplay;
  if (!r || Object.keys(r).sort().join(',') !== 'hash,pushes,ticks,version' || r.version!==1 ||
      typeof r.hash !== 'string' || !/^[a-f0-9]{64}$/.test(r.hash) ||
      !Number.isInteger(r.ticks) || r.ticks<0 || r.ticks>MAX_PLATFORMER_TICKS ||
      !Array.isArray(r.pushes) || r.pushes.length>MAX_PUSHES) throw new Error('Invalid platformer replay');
  let last=-1;
  for(const a of r.pushes){
    if(!Array.isArray(a)||a.length!==6||!Number.isInteger(a[0])||a[0]<=last||a[0]>=r.ticks||a[0]%3!==0||
      typeof a[1]!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(a[1])||
      ![-1,1,2].includes(a[2])||!Number.isInteger(a[3])||a[3]<1||a[3]>100||
      !a.slice(4).every(n=>Number.isInteger(n)&&Math.abs(n as number)<=512000)) throw new Error('Invalid push');
    last=a[0];
  }
  if(r.pushes.length===MAX_PUSHES&&last+1!==r.ticks)throw new Error('Replay exhausted before final tick');
  return r;
}
