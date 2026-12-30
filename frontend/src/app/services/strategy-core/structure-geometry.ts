import type {Material} from '../../models/economy.types';
import {aggregate} from '../material.rules';
import {footprintAt,type Cell} from './grid';
import type {StrategyBuilding,StrategyConfig} from './simulation';

export type BuildingRotation=0|90|180|270;
export interface BuildingOrientation {angle:BuildingRotation;sprite_asset_id?:string}
export interface BuildingUpgrade {to:string;costs:Material[];duration_ticks:number}
export interface BuildingConstruction {
  /** The 0° orientation is implicit; non-zero directions must be authored. */
  orientations?:BuildingOrientation[];
  demolish_refund_percent?:number;
  upgrades?:BuildingUpgrade[];
  rally?:boolean;
}
export function isBuildingRotation(value:unknown):value is BuildingRotation{return value===0||value===90||value===180||value===270;}
export function rotationOptions(d:StrategyBuilding|undefined):readonly BuildingRotation[]{return [0,...(d?.construction?.orientations??[]).map(x=>x.angle).filter(x=>x!==0)];}
export function rotationAllowed(d:StrategyBuilding|undefined,rotation:unknown):boolean{return rotation===undefined||isBuildingRotation(rotation)&&rotationOptions(d).includes(rotation);}
export function buildingDimensions(d:Pick<StrategyBuilding,'width'|'height'>,rotation:BuildingRotation=0):{width:number;height:number}{
  return rotation===90||rotation===270?{width:d.height,height:d.width}:{width:d.width,height:d.height};
}
export function structureDimensions(c:StrategyConfig,b:{type:string;rotation?:BuildingRotation}):{width:number;height:number}{
  const d=c.buildings.find(d=>d.id===b.type);return d?buildingDimensions(d,b.rotation):{width:1,height:1};
}
export function structureFootprint(c:StrategyConfig,b:Cell&{type:string;rotation?:BuildingRotation}){
  const area=structureDimensions(c,b);return footprintAt(b,area.width,area.height);
}
export function orientedSprite(d:StrategyBuilding|undefined,angle:BuildingRotation=0):string|undefined{
  return d?.construction?.orientations?.find(o=>o.angle===angle)?.sprite_asset_id??d?.sprite_asset_id;
}
/** Only resources actually debited in this part of the journal are a refund basis.
 * Free authored start buildings do not mint resources when removed. */
export function constructionInvestment(d:StrategyBuilding,paid:readonly Material[]):{invested?:Material[]}{
  if(!d.construction)return {};
  return {invested:[...(aggregate(paid)??[])].filter(([,n])=>n>0).map(([resource_id,amount])=>({resource_id,amount}))};
}
export function combinedInvestment(previous:readonly Material[]|undefined,costs:readonly Material[]):Material[]{
  return [...(aggregate([...(previous??[]),...costs])??[])].filter(([,n])=>n>0).map(([resource_id,amount])=>({resource_id,amount}));
}
