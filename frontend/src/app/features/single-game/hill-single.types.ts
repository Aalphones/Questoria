import { type HillConfig, type HillGarage, type HillAction, type HillPart, isHillConfig, readHillReplay } from '../events/hill-climb/hill.rules';
export interface HillTrack { readonly id:string;readonly label:string;readonly config:HillConfig;readonly unlock?:{readonly track_id:string;readonly distance:number}; }
export interface HillTrackConfig {readonly kind:'hill_climb';readonly config:HillConfig;readonly tracks?:readonly HillTrack[]}
export type HillDirectAction =
  | {readonly type:'single_game_hill_upgrade';readonly expected:number;readonly part:HillPart;readonly expectedLevel:number}
  | {readonly type:'single_game_hill_start';readonly expected:number;readonly track:string}
  | {readonly type:'single_game_hill_checkpoint'|'single_game_hill_finish';readonly serial:number;readonly expected:number;readonly replay:string};
export type HillTrackRecords=Readonly<Record<string,number>>;
export type { HillGarage };
export const HILL_DIRECT_DEFAULT='default';
export const HILL_DIRECT_TRACK_MAX=12;
export const HILL_DIRECT_DISTANCE_MAX=5000;
export const hillTrackId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
export function hillTracks(game:HillTrackConfig):HillTrack[]{
  return [{id:HILL_DIRECT_DEFAULT,label:game.config.question,config:game.config},...(game.tracks??[])];
}
export function isHillTrackConfig(value:unknown):value is HillTrackConfig{
  const c=value as HillTrackConfig;
  if(!c||typeof c!=='object'||c.kind!=='hill_climb'||!isHillConfig(c.config)||c.config.mode!=='endless')return false;
  if(c.tracks===undefined)return true;
  if(!Array.isArray(c.tracks)||c.tracks.length>HILL_DIRECT_TRACK_MAX-1)return false;
  const seen=new Set<string>([HILL_DIRECT_DEFAULT]);
  for(const t of c.tracks){
    if(!t||typeof t!=='object'||!hillTrackId(t.id)||seen.has(t.id)||typeof t.label!=='string'||!t.label.trim()||t.label.length>120||
      !isHillConfig(t.config)||t.config.mode!=='endless'||t.config.garage_id!==c.config.garage_id)return false;
    if(t.unlock!==undefined&&(!t.unlock||typeof t.unlock!=='object'||!seen.has(t.unlock.track_id)||!Number.isInteger(t.unlock.distance)||t.unlock.distance<1||t.unlock.distance>HILL_DIRECT_DISTANCE_MAX))return false;
    seen.add(t.id);
  }
  return true;
}
export function hillTrackUnlocked(track:HillTrack,records:HillTrackRecords):boolean{
  return !track.unlock||(records[track.unlock.track_id]??0)>=track.unlock.distance;
}
/** Cursor counts simulated ticks + discrete actions; RLE continuation may extend the final drive. */
export function hillCursor(raw:string):number{
  return readHillReplay(raw)?.reduce((n,a)=>n+(a.type==='drive'?a.ticks:1),0)??-1;
}
export function isHillContinuation(previous:readonly HillAction[],next:readonly HillAction[]):boolean{
  if(next.length<previous.length)return false;
  return previous.every((old,i)=>{
    const current=next[i];
    if(i===previous.length-1&&old.type==='drive'&&current.type==='drive')
      return current.ticks>=old.ticks&&current.gas===old.gas&&current.brake===old.brake&&current.nitro===old.nitro;
    return JSON.stringify(old)===JSON.stringify(current);
  });
}
