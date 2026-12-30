import type { CityPaintCommand } from '../models/economy.types';
import type { WorldSave } from '../models/savegame.types';
import type { Reduction, RejectReason, WorldEffect, WorldRules } from '../models/world-actions.types';
import { applyCityCommand } from './city-moves.rules';
import { applyBaseCommand } from './economy.rules';
import { settle } from './production.rules';
import { applyPaintBatch, PAINT_BATCH_LIMIT, previewPaintBatch } from './strategy-core/grid-paint';
import type { Cell } from './strategy-core/grid';

interface Item {readonly index:number; readonly spot?:Cell; readonly id?:string}
interface Working {
  readonly save:WorldSave;
  readonly effects:readonly WorldEffect[];
}
const validCell=(p:Cell)=>Number.isSafeInteger(p?.x)&&Number.isSafeInteger(p?.y)&&Math.abs(p.x)<=999999&&Math.abs(p.y)<=999999;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=100;
function items(command:CityPaintCommand):Item[]|null {
  if(command.mode==='build'){
    if(!validId(command.buildingId)||!Array.isArray(command.spots)||command.spots.length<1||command.spots.length>PAINT_BATCH_LIMIT||
      !command.spots.every(validCell)||new Set(command.spots.map(p=>p.x+','+p.y)).size!==command.spots.length)return null;
    return command.spots.map((spot,index)=>({spot,index}));
  }
  if(command.mode!=='store'&&command.mode!=='remove'||!Array.isArray(command.ids)||command.ids.length<1||command.ids.length>PAINT_BATCH_LIMIT||
    !command.ids.every(validId)||new Set(command.ids).size!==command.ids.length)return null;
  return command.ids.map((id,index)=>({id,index}));
}
function step(command:CityPaintCommand,worldId:string,actionId:string,nowMs:number,rules:WorldRules) {
  return (working:Working,item:Item)=>{
    const current=settle(working.save.state.worldProgress,rules,nowMs);
    if('error' in current)return {ok:false as const,reason:current.error};
    const save={...working.save,state:{...working.save.state,worldProgress:current.world}};
    const next=command.mode==='build'&&item.spot
      ?applyBaseCommand(save,{type:'build',buildingId:command.buildingId,...item.spot},actionId+'-p'+item.index,nowMs,rules,current)
      :item.id?applyCityCommand(save,{type:command.mode==='store'?'store_building':'remove_building',id:item.id},worldId,nowMs,rules,current)
      :{error:'invalid' as const,path:'city_paint'};
    if('error' in next)return {ok:false as const,reason:next.error};
    return {ok:true as const,state:{save:next.state,effects:[...working.effects,...next.effects]}};
  };
}
/** Preview invokes precisely the same rules as commit, including accumulated
 * stock costs, residency, dependencies, storage and per-building limits.
 * Nothing is written and invalid items do not mutate the tentative state. */
export function previewCityPaint(save:WorldSave,command:CityPaintCommand,worldId:string,nowMs:number,rules:WorldRules){
  const list=items(command);
  if(!list)return {accepted:[] as number[],rejected:[] as {index:number;reason:RejectReason}[]};
  const preview=previewPaintBatch< Item,Working >({save,effects:[]},list,step(command,worldId,'paint-preview',nowMs,rules));
  return {accepted:preview.accepted.map(i=>i.index),rejected:preview.rejected.map(r=>({index:r.item.index,reason:r.reason as RejectReason}))};
}
/** A single journal command per owning city section. All effects commit
 * together or none do, including on optimistic rebase after device change. */
export function applyCityPaint(save:WorldSave,command:CityPaintCommand,worldId:string,actionId:string,nowMs:number,rules:WorldRules):Reduction {
  const list=items(command);
  if(!list)return {error:'invalid',path:'city_paint'};
  const result=applyPaintBatch< Item,Working >({save,effects:[]},list,step(command,worldId,actionId,nowMs,rules));
  return result.ok?{state:result.state.save,effects:result.state.effects}:{error:result.reason as RejectReason,path:'city_paint'};
}
