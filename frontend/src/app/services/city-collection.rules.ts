import type { WorldProgress } from '../models/world-progress.types';
import type { Material } from '../models/economy.types';
import type { BaseSnapshot } from './base-view.rules';
import { claimableStores } from './strategy-core/economic-primitives';

export function readyContents(world:WorldProgress,instanceId:string,nowMs:number):Material[]{
  const contents:Material[]=[];
  const production=world.production[instanceId],order=world.orders[instanceId];
  if(production?.resourceId&&production.ready>0)contents.push({resource_id:production.resourceId,amount:production.ready});
  if(order&&order.readyAtMs<=nowMs&&order.units>0)contents.push({resource_id:order.resourceId,amount:order.units});
  return contents;
}
export function claimableCityIds(snapshot:BaseSnapshot,ids:readonly string[]=snapshot.placed.map(v=>v.instance.id)):string[]{
  const standing=new Set(snapshot.placed.map(v=>v.instance.id));
  const settled=snapshot.settlement.world;
  return claimableStores([...new Set(ids)].sort().filter(id=>standing.has(id)).map(id=>({
    id,contents:readyContents(settled,id,snapshot.nowMs),
  })),snapshot.settlement.free);
}
