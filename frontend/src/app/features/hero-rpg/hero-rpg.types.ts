import { Hero, isSquadConfig, Roster } from '../events/squad-battle/squad.rules';
import type { WorldConfig } from '../../models/content.types';
import type { WorldProgress } from '../../models/world-progress.types';

/** Einstieg ohne Scheinkampf: Pflichtmissionen führen Erzählung oder Kampf, der Kader kommt nach genau einem Knoten. */
export interface CampaignPolicy {
  readonly mode: 'mixed';
  readonly roster_after_node: { readonly map_id: string; readonly node_id: string };
}

/** Der dauerhafte Heldenkatalog einer RPG-Welt; Begegnungen verwenden exakt diesen Katalog. */
export interface HeroRpgConfig {
  readonly roster_id:string;
  readonly team_size:number;
  readonly heroes:Hero[];
  /** Fehlt: bisheriges Profil, in dem jede Hauptmission einen Kampf braucht und der Kader von Beginn an steht. */
  readonly campaign_policy?: CampaignPolicy;
  /** Mission aus `roster_after_node`, deren Abschluss den Kader freischaltet; vom Server bzw. den Regeln ergänzt. */
  readonly rosterUnlocked?: string | null;
}

export function isCampaignPolicy(value:unknown):value is CampaignPolicy {
  const policy=value as CampaignPolicy;
  return !!policy&&typeof policy==='object'&&!Array.isArray(policy)&&policy.mode==='mixed'
    &&!!policy.roster_after_node&&typeof policy.roster_after_node==='object'
    &&typeof policy.roster_after_node.map_id==='string'&&typeof policy.roster_after_node.node_id==='string';
}

export function isHeroRpgConfig(value:unknown):value is HeroRpgConfig {
  const c=value as HeroRpgConfig;
  if (!c||typeof c!=='object'||!Array.isArray(c.heroes))return false;
  if (c.campaign_policy!==undefined&&!isCampaignPolicy(c.campaign_policy))return false;
  const starter=c.heroes.find(h=>h?.starter===true);
  return !!starter&&isSquadConfig({...c,title:'Helden-RPG',waves:[[starter]]});
}

/** Die Pflichtmission, deren Abschluss den Kader freischaltet; `null` ohne gemischtes Profil. */
export function rosterUnlockMission(world:Pick<WorldConfig,'arc_overview'|'maps'>,config:HeroRpgConfig):string|null {
  const after=config.campaign_policy?.roster_after_node;
  if(!after)return null;
  if(config.rosterUnlocked!==undefined)return config.rosterUnlocked;
  if(!world.arc_overview.stages.some(stage=>stage.map_id===after.map_id))return null;
  const map=world.maps.find(entry=>entry.id===after.map_id);
  const node=map?.nodes.find(entry=>entry.id===after.node_id);
  return node?.episode_ref??null;
}

/** Steht der Kader bereit? Ohne gemischtes Profil, mit bestätigtem Abschluss oder bestehendem Kader ja. */
export function rosterReady(config:HeroRpgConfig|undefined,progress:Pick<WorldProgress,'completedMissions'|'rosterUnlocked'|'heroRosters'>):boolean {
  if(!config?.campaign_policy)return true;
  if(progress.rosterUnlocked===true)return true;
  const existing=progress.heroRosters?.[config.roster_id];
  if(existing&&Object.keys(existing.levels).length>0)return true;
  const mission=config.rosterUnlocked??null;
  return mission!==null&&progress.completedMissions.includes(mission);
}

/** Der Kader ist frei, sobald das gemischte Profil den Abschluss der referenzierten Pflichtmission bestätigt. */
export function isRosterUnlocked(world:Pick<WorldConfig,'arc_overview'|'maps'>,config:HeroRpgConfig|undefined,progress:Pick<WorldProgress,'completedMissions'|'rosterUnlocked'|'heroRosters'>,isCompleted:(id:string)=>boolean):boolean {
  if(!config?.campaign_policy)return true;
  if(progress.rosterUnlocked===true)return true;
  const existing=progress.heroRosters?.[config.roster_id];
  if(existing&&Object.keys(existing.levels).length>0)return true;
  const mission=rosterUnlockMission(world,config);
  return mission!==null&&(progress.completedMissions.includes(mission)||isCompleted(mission));
}

/** Ein Releasewechsel darf die Bedeutung eines bezahlten Besitzes nicht still verlieren. */
export function keepsHeroRoster(before:HeroRpgConfig|undefined, after:HeroRpgConfig|undefined, roster:Roster|undefined):boolean {
  if(!before||!roster)return true;
  if(!after||after.roster_id!==before.roster_id)return false;
  return Object.entries(roster.levels).every(([id,level])=>{
    const hero=after.heroes.find(h=>h.id===id);
    if(!hero||level>(hero.max_level??1)||(roster.ranks?.[id]??1)>(hero.max_rank??1))return false;
    return Object.entries(roster.equipment?.[id]??{}).every(([slot,item])=>hero.equipment?.some(g=>g.slot===slot&&g.item_id===item));
  });
}
