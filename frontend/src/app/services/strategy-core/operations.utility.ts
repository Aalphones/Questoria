import type {StrategyConfig,StrategyState} from './simulation';
import type {OpsAction,OpsUtilityState} from './operations.types';
import {opConfig,opState,ownBuilding} from './operations.shared';

export function initUtility(c:StrategyConfig):OpsUtilityState{
  const u=opConfig(c)?.utilities;
  return {links:Object.fromEntries((u?.links??[]).map(l=>[l.id,l.enabled!==false])),
    enabled:Object.fromEntries((u?.nodes??[]).map(n=>[n.id,true])),
    stored:Object.fromEntries((u?.nodes??[]).filter(n=>n.storage).map(n=>[n.id,n.initial??0])),supplied:{},flow:{}};
}
export function opsUtilityReady(s:StrategyState,building:string):boolean{
  const o=opState(s);
  // A special key is persisted for each required building; absence means no
  // authored utility constraint. Multiple media compose with logical AND.
  return (o?.utility.supplied['ready:'+building]??1)>0;
}
interface Edge{id:string;from:string;to:string;capacity:number;direction:1|-1}
export function advanceUtility(c:StrategyConfig,s:StrategyState):void{
  const o=opState(s),definition=opConfig(c)?.utilities;if(!o||!definition)return;
  const u=o.utility,active=new Set(definition.nodes.filter(n=>u.enabled[n.id]!==false&&ownBuilding(s,n.building)).map(n=>n.id));
  const sources:Record<string,number>={},generation:Record<string,number>={},stored:Record<string,number>={...u.stored};
  for(const n of definition.nodes){
    if(!active.has(n.id))continue;
    generation[n.id]=n.production??0;sources[n.id]=generation[n.id]+(stored[n.id]??0);
  }
  const edges:Edge[]=[];
  for(const link of definition.links){
    if(!u.links[link.id]||!active.has(link.from)||!active.has(link.to))continue;
    edges.push({...link,direction:1});
    if(link.bidirectional)edges.push({id:link.id,from:link.to,to:link.from,capacity:link.capacity,direction:-1});
  }
  const flow:Record<string,number>={},supplied:Record<string,number>={};
  const move=(target:string,requested:number,sourceBudget:Record<string,number>,used:Record<string,number>,skipTarget=false):number=>{
    let total=0;
    while(total<requested){
      const ids=Object.keys(sourceBudget).filter(id=>sourceBudget[id]>0&&(!skipTarget||id!==target)).sort();
      const queue=ids.map(id=>({id,source:id,path:[] as Edge[]}));
      const visited=new Set(ids);let found:typeof queue[number]|undefined;
      for(const current of queue){if(current.id===target){found=current;break;}
        for(const e of edges.filter(e=>e.from===current.id)){
          if(visited.has(e.to)||e.capacity-Math.abs(used[e.id]??0)<=0)continue;
          visited.add(e.to);queue.push({id:e.to,source:current.source,path:[...current.path,e]});
        }
      }
      if(!found)break;
      const amount=Math.min(requested-total,sourceBudget[found.source],...found.path.map(e=>e.capacity-Math.abs(used[e.id]??0)));
      if(amount<=0)break;
      sourceBudget[found.source]-=amount;total+=amount;
      for(const e of found.path)used[e.id]=(used[e.id]??0)+e.direction*amount;
    }
    return total;
  };
  const consumers=definition.nodes.filter(n=>(n.demand??0)>0).sort((a,b)=>(b.priority??0)-(a.priority??0)||a.id.localeCompare(b.id));
  for(const n of consumers){
    let delivered=0;
    if(active.has(n.id)){
      const budget={...sources},candidate={...flow};delivered=move(n.id,n.demand!,budget,candidate);
      // A fully required consumer doesn't waste scarce capacity on a run it
      // cannot start. A partial consumer may explicitly take what exists.
      if(n.required!==false&&delivered<n.demand!)delivered=0;
      else{Object.assign(sources,budget);Object.assign(flow,candidate);}
    }
    supplied[n.id]=delivered;
    const ready='ready:'+n.building;
    if(n.required!==false)supplied[ready]=(supplied[ready]??1)&&delivered>=n.demand!?1:0;
  }
  // Existing stored stock is consumed only after current generation.
  for(const n of definition.nodes){
    if(!active.has(n.id)||!n.storage)continue;
    const used=Math.max(0,(generation[n.id]??0)+(stored[n.id]??0)-(sources[n.id]??0));
    const fromStore=Math.max(0,used-(generation[n.id]??0));
    stored[n.id]=Math.max(0,(stored[n.id]??0)-fromStore);
    sources[n.id]=Math.max(0,(generation[n.id]??0)-Math.min(used,generation[n.id]??0));
  }
  // Charge batteries/tanks from leftover *generation*, not one another's
  // stored capacity; deterministic priority is authored ID.
  for(const n of definition.nodes.filter(n=>n.storage&&active.has(n.id)).sort((a,b)=>a.id.localeCompare(b.id))){
    const room=n.storage!-(stored[n.id]??0);
    const local=Math.min(room,sources[n.id]??0);sources[n.id]=(sources[n.id]??0)-local;
    const remote=move(n.id,room-local,sources,flow,true);
    stored[n.id]=(stored[n.id]??0)+local+remote;
  }
  u.stored=stored;u.supplied=supplied;u.flow=flow;
}
export function utilityAction(c:StrategyConfig,s:StrategyState,a:OpsAction):string|null|undefined{
  const u=opState(s)?.utility,d=opConfig(c)?.utilities;
  if(a.type==='utility_link'){if(!u||!d?.links.some(x=>x.id===a.link))return 'link';u.links[a.link]=a.enabled;return null;}
  if(a.type==='utility_source'){if(!u||!d?.nodes.some(x=>x.id===a.node))return 'node';u.enabled[a.node]=a.enabled;return null;}
  return undefined;
}
