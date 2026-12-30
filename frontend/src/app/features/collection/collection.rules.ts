import type { WorldContext } from '../../models/content.types';
import type { AwardSource, WorldRules } from '../../models/world-actions.types';
import type { WorldProgress } from '../../models/world-progress.types';
import { conditionHint } from '../../services/achievement.rules';
import { allTrophyRewardIds } from '../../services/trophy.rules';

export type CollectionCategory = 'Sammelkarte' | 'Medaille' | 'Erfolg';
export interface Collectible {
  readonly key: string;
  readonly worldId: string;
  readonly worldName: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly category: CollectionCategory;
  readonly earned: boolean;
  readonly hint: string;
  readonly description?: string;
  readonly archived: boolean;
}
interface AwardIds { readonly cards: readonly string[]; readonly rewards: readonly string[] }
export interface CollectionSource {
  readonly world: WorldContext;
  readonly rules?: WorldRules;
  readonly legacySources: ReadonlyMap<string, string>;
}
function listedAwards(source: AwardSource): AwardIds {
  if (typeof source === 'string') return { cards:[source], rewards:[] };
  if ('choice' in source) return { cards:source.choice.card_ids??[], rewards:source.choice.reward_ids??[] };
  if ('$bind' in source) return { cards:[], rewards:[] };
  return source.kind==='card'?{cards:[source.id],rewards:[]}:{cards:[],rewards:[source.id]};
}
/** Releases are metadata only. The authoritative profile save determines ownership. */
export function projectCollection(source: CollectionSource, progress: WorldProgress, achievements: ReadonlySet<string>,
  assetUrl: (world: WorldContext, asset: string) => string, archived = false): Collectible[] {
  const {world,rules,legacySources}=source;
  const places=world.maps.flatMap(area=>area.nodes.flatMap(({episode_ref,name})=>episode_ref?[{id:episode_ref,name}]:[]));
  const cardPlaces=new Map(legacySources), medalPlaces=new Map<string,string>();
  for (const {id,name} of places) {
    const mission=rules?.missions?.[id], awards=Object.values(mission?.awards??{}).map(listedAwards);
    const rewardIds=[...(mission?.first_clear_reward_ids??[]),...(mission?.repeat_reward_ids??[]),
      ...allTrophyRewardIds(mission),...(rules?.progression?.transitions.find(({episodeId})=>episodeId===id)?.rewardIds??[]),
      ...awards.flatMap(({rewards})=>rewards)];
    for(const card of awards.flatMap(({cards})=>cards))cardPlaces.set(card,name);
    for(const rewardId of rewardIds){
      const reward=rules?.rewards?.[rewardId];
      for(const card of reward?.cards??[])cardPlaces.set(card,name);
      for(const medal of reward?.medals??[])medalPlaces.set(medal,name);
    }
  }
  for(const {id,name} of places){
    const {card_id,medal_id}=rules?.missions?.[id]?.collectible??{};
    if(card_id!==undefined)cardPlaces.set(card_id,name);
    if(medal_id!==undefined)medalPlaces.set(medal_id,name);
  }
  const collect=(category:CollectionCategory,id:string,name:string,earned:boolean,image:string|undefined,hint:string,description?:string):Collectible=>({
    key:JSON.stringify([world.world_id,category,id]),worldId:world.world_id,worldName:world.title,category,name,earned,hint,description,archived,
    imageUrl:earned&&image?assetUrl(world,image):null,
  });
  const where=(place:string|undefined)=>place?`Zu holen bei „${place}“.`:'Fundort nicht bekannt.';
  return [
    ...(world.cards?.cards??[]).map(({id,name,asset})=>collect('Sammelkarte',id,name??id,progress.cards.includes(id),asset,where(cardPlaces.get(id)))),
    ...Object.values(world.economy?.medal??{}).map(({id,name,icon_asset_id})=>collect('Medaille',id,name,progress.medals.includes(id),icon_asset_id,where(medalPlaces.get(id)))),
    ...(world.achievements??[]).map(({key,title,icon,condition,description})=>collect('Erfolg',key,title,achievements.has(key),icon,conditionHint(condition,world),description)),
  ];
}
/** The active definition wins; old authorized release entries only fill owned missing slots. */
export function mergeCollection(current:readonly Collectible[], historical:readonly Collectible[]):Collectible[]{
  const result=new Map(current.map(item=>[item.key,item]));
  for(const item of historical)if(item.earned&&!result.has(item.key))result.set(item.key,item);
  return [...result.values()];
}
export function normalizeSearch(value:string):string{return value.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('de').trim();}
