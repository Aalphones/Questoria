import type { WorldConfig } from '../../models/content.types';
import type { ProgressState } from '../../models/game-state.types';
import type { WorldProgress } from '../../models/world-progress.types';
import { nodeStates, stageStates } from '../../services/progress.rules';
import { isRosterUnlocked } from './hero-rpg.types';

export interface RpgMission {
  readonly id:string;
  readonly nodeId:string;
  readonly name:string;
  readonly kind:string;
  readonly optional:boolean;
  readonly encounter:'story'|'battle'|null;
  readonly state:ProgressState;
}
export interface RpgChapter {
  readonly id:string;
  readonly title:string;
  readonly image:string;
  readonly state:ProgressState;
  readonly missions:readonly RpgMission[];
}

/** Eine Kampagne verwendet exakt die normalen Etappen und Missionen eines Releases. */
export function rpgCampaign(world:WorldConfig, progress:WorldProgress, isCompleted:(id:string)=>boolean):readonly RpgChapter[] {
  const complete=(id:string)=>progress.completedMissions.includes(id)||isCompleted(id);
  const stages=stageStates(world,complete);
  return world.arc_overview.stages.flatMap(stage=>{
    const map=world.maps.find(m=>m.id===stage.map_id);
    if(!map)return [];
    const state=stages.get(map.id)??'locked';
    const nodes=nodeStates(world,map,complete,state);
    return [{id:map.id,title:stage.name,image:stage.illustration,state,missions:map.nodes.flatMap(n=>{
      if(!n.episode_ref)return [];
      const rule=world.economy?.mission[n.episode_ref];
      return [{
        id:n.episode_ref,nodeId:n.id,name:n.name,kind:n.kind??'level',
        optional:rule?.optional===true,
        encounter:rule?.encounter==='story'||rule?.encounter==='battle'?rule.encounter:null,
        state:nodes.get(n.id)??'locked',
      }];
    })}];
  });
}
export function rpgMissionAvailable(world:WorldConfig, progress:WorldProgress, episodeId:string,isCompleted:(id:string)=>boolean):boolean {
  return rpgCampaign(world,progress,isCompleted).some(c=>c.missions.some(m=>m.id===episodeId&&m.state!=='locked'));
}
/** Der Hub und jeder direkte Aufruf prüfen dieselbe Freischaltung des Kaders. */
export function rpgRosterUnlocked(world:WorldConfig, progress:WorldProgress, isCompleted:(id:string)=>boolean):boolean {
  return isRosterUnlocked(world,world.hero_rpg,progress,isCompleted);
}
