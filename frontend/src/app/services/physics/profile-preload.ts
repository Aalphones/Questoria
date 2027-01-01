import type {WorldRules} from '../../models/world-actions.types';
const profiles=new Map<string,(config:unknown)=>Promise<void>>();
/** Registration is code-owned, never from content. No solver is initialized by registering. */
export function registerPhysicsProfilePreloader(profile:string,prepare:(config:unknown)=>Promise<void>):void{
  if(profiles.has(profile))throw new Error('Physics: duplicate profile registration '+profile);
  profiles.set(profile,prepare);
}
function profileOf(config:unknown):string|undefined{
  if(!config||typeof config!=='object')return undefined;
  const v=(config as {physics_profile?:unknown}).physics_profile;
  return typeof v==='string'?v:undefined;
}
/** Prepare release-bound profiles before publishing synchronous journal rules. Legacy does nothing. */
export async function preparePhysicsRules(rules:WorldRules):Promise<void>{
  const configs:unknown[]=[];
  for(const mission of Object.values(rules.missions??{})){
    configs.push(...Object.values(mission.hillClimbs??{}));
    const rallies=(mission as {rallies?:Readonly<Record<string,unknown>>}).rallies;
    if(rallies)configs.push(...Object.values(rallies));
  }
  const game=rules.singleGame;
  if(game&&'config' in game){
    configs.push(game.config);
    if('tracks' in game&&Array.isArray(game.tracks))for(const track of game.tracks)configs.push(track.config);
  }
  const seen=new Set<string>();
  for(const config of configs){
    const profile=profileOf(config);if(!profile)continue;
    const prepare=profiles.get(profile);
    if(!prepare)throw new Error('Diese Welt benötigt ein noch nicht verfügbares Physikprofil.');
    // Same physical record need not be prepared twice per release.
    const key=JSON.stringify(config);if(seen.has(key))continue;seen.add(key);
    if(seen.size>64)throw new Error('Zu viele Physikprofile in dieser Welt.');
    await prepare(config);
  }
}
