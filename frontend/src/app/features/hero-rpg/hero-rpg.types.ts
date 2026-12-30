import { Hero, isSquadConfig, Roster } from '../events/squad-battle/squad.rules';

/** Der dauerhafte Heldenkatalog einer RPG-Welt; Begegnungen verwenden exakt diesen Katalog. */
export interface HeroRpgConfig {
  readonly roster_id:string;
  readonly team_size:number;
  readonly heroes:Hero[];
}

export function isHeroRpgConfig(value:unknown):value is HeroRpgConfig {
  const c=value as HeroRpgConfig;
  if (!c||typeof c!=='object'||!Array.isArray(c.heroes))return false;
  const starter=c.heroes.find(h=>h?.starter===true);
  return !!starter&&isSquadConfig({...c,title:'Helden-RPG',waves:[[starter]]});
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
