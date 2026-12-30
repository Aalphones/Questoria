import {tradeCommand} from './civic';
import {marketPrice} from './economy';
import type {StrategyConfig,StrategyState} from './simulation';
import type {OpsBranchPolicy,OpsBranchRun} from './operations.types';
import {opConfig,opState,opPath,opRows,opId,opInteger,opUnique,opText,opObject,ownBuilding,pay,storageCapacity,startPoint} from './operations.shared';
import {staffAction,workerReady} from './operations.staff';
import {logisticsCommand,reservedInbound} from './logistics';

export function validBranches(c:StrategyConfig):boolean{
  const o=opConfig(c);if(!o?.branches)return true;
  const capacity=(building:string,key:string)=>c.buildings.find(b=>b.id===c.starting_buildings.find(s=>s.id===building&&s.side==='player')?.type)?.storage?.find(r=>r.resource_id===key)?.capacity??0;
  if(!o.currency)return false;
  return opRows<OpsBranchPolicy>(o.branches,16,b=>{
    const site=o.sites?.find(s=>s.id===b.site);
    return opId(b.id)&&opText(b.label)&&!!site&&opInteger(b.every_ticks,20,6000)&&opInteger(b.budget,0,10000000)&&
      (b.staff===undefined||opRows<NonNullable<OpsBranchPolicy['staff']>[number]>(b.staff,12,r=>site.buildings.includes(r.building)&&!!o.roles?.some(x=>x.id===r.role)&&opInteger(r.count,1,16)&&opInteger(r.priority,0,100)&&opInteger(r.cost,1,100000)&&(!r.qualification||!!o.qualifications?.includes(r.qualification))))&&
      (b.inventory===undefined||!!c.logistics&&opRows<NonNullable<OpsBranchPolicy['inventory']>[number]>(b.inventory,12,r=>site.buildings.includes(r.target)&&r.source!==r.target&&opInteger(r.minimum,1,capacity(r.target,r.resource_id))&&opInteger(r.reserve,0,capacity(r.source,r.resource_id)-1)&&opInteger(r.batch,1,Math.min(capacity(r.source,r.resource_id)-r.reserve,capacity(r.target,r.resource_id)))&&opInteger(r.priority,0,100)&&opInteger(r.cost,1,100000)))&&
      (b.purchases===undefined||!!c.civic&&c.civic.currency===o.currency&&opRows<NonNullable<OpsBranchPolicy['purchases']>[number]>(b.purchases,12,r=>{const offer=c.civic!.offers.find(x=>x.id===r.offer);const building=c.starting_buildings.find(x=>x.id===r.building);return site.buildings.includes(r.building)&&!!offer&&offer.direction==='import'&&offer.market===building?.type&&opInteger(r.minimum,1,capacity(r.building,offer.resource_id))&&opInteger(r.max_price,1,100000)&&opInteger(r.priority,0,100);}));
  })&&opUnique(o.branches)&&new Set(o.branches.map(b=>b.site)).size===o.branches.length&&
  new Set(o.branches.flatMap(b=>(b.staff??[]).map(r=>r.building+':'+r.role+':'+(r.qualification??'')))).size===o.branches.reduce((n,b)=>n+(b.staff?.length??0),0)&&
  new Set(o.branches.flatMap(b=>(b.inventory??[]).map(r=>r.target+':'+r.resource_id))).size===o.branches.reduce((n,b)=>n+(b.inventory?.length??0),0)&&new Set(o.branches.flatMap(b=>(b.purchases??[]).map(r=>r.building+':'+r.offer))).size===o.branches.reduce((n,b)=>n+(b.purchases?.length??0),0);
}
export function initialBranches(c:StrategyConfig):Record<string,OpsBranchRun>|undefined{
  const b=opConfig(c)?.branches;return b?Object.fromEntries(b.map(r=>[r.id,{next:r.every_ticks,spent:0,staffMoves:0,orders:0,purchases:0,reason:null}])):undefined;
}
const autoRoute=(branch:number,policy:number)=>'route-auto-'+branch+'-'+policy;
export function advanceBranches(c:StrategyConfig,s:StrategyState):void{
  const o=opConfig(c),state=opState(s);if(!o?.branches||!state?.branches)return;
  // Auto routes are one-shot purchases of a physical transfer. The route
  // disappears after loading, but its live carrier continues and retains the
  // destination reservation; a new order cannot exist until it deposits.
  if(s.logistics)s.logistics.routes=s.logistics.routes.filter(r=>!r.id.startsWith('route-auto-')||!s.logistics!.carriers.some(p=>p.route===r.id));
  const allStaff=o.branches.flatMap(b=>(b.staff??[]).map(r=>({...r,site:b.site})));
  const assigned=(building:string,role:string,qualification?:string)=>state.workers.filter(w=>w.home===building&&o.staff?.find(d=>d.id===w.id)?.role===role&&(!qualification||w.qualifications.includes(qualification))).length;
  const ordered=o.branches.map((b,i)=>({b,i})).sort((a,b)=>Math.max(0,...(b.b.staff??[]).map(r=>r.priority),...(b.b.inventory??[]).map(r=>r.priority),...(b.b.purchases??[]).map(r=>r.priority))-Math.max(0,...(a.b.staff??[]).map(r=>r.priority),...(a.b.inventory??[]).map(r=>r.priority),...(a.b.purchases??[]).map(r=>r.priority))||a.i-b.i);
  for(const {b,i} of ordered){
    const r=state.branches[b.id];if(s.tick<r.next)continue;r.next=s.tick+b.every_ticks;r.reason=null;
    const canPay=(cost:number)=>r.spent+cost<=b.budget;
    const decisions=[...(b.staff??[]).map((rule,j)=>({kind:'staff' as const,rule,j})),...(b.inventory??[]).map((rule,j)=>({kind:'inventory' as const,rule,j})),...(b.purchases??[]).map((rule,j)=>({kind:'purchase' as const,rule,j}))].sort((a,b)=>b.rule.priority-a.rule.priority||a.j-b.j);
    for(const entry of decisions){
      if(entry.kind==='staff'){
        const x=entry.rule;if(assigned(x.building,x.role,x.qualification)>=x.count||!ownBuilding(s,x.building))continue;
        const candidates=state.workers.filter(w=>w.home!==x.building&&!w.reservedBy&&workerReady(c,s,w)&&o.staff?.find(d=>d.id===w.id)?.role===x.role&&(!x.qualification||w.qualifications.includes(x.qualification))&&
          allStaff.filter(d=>d.building===w.home&&d.role===x.role&&(!d.qualification||w.qualifications.includes(d.qualification))).every(d=>assigned(d.building,d.role,d.qualification)>d.count)&&opPath(c,s,w,x.building)!==null).sort((a,b)=>(opPath(c,s,a,x.building)?.length??Infinity)-(opPath(c,s,b,x.building)?.length??Infinity)||a.id.localeCompare(b.id));
        const w=candidates[0];if(!w){r.reason='staff';continue;}
        if(!canPay(x.cost)||!pay(c,s,x.building,x.cost)){r.reason='budget';continue;}
        if(staffAction(c,s,{type:'staff_site',site:x.building,worker:w.id})===null){r.spent+=x.cost;r.staffMoves++;}
      }else if(entry.kind==='inventory'&&s.logistics){
        const x=entry.rule,key=autoRoute(i,entry.j),l=s.logistics;
        if(l.carriers.some(p=>p.route===key)||l.routes.some(p=>p.id===key)||l.routes.some(p=>p.source===x.source&&p.target===x.target&&p.resource_id===x.resource_id))continue;
        const target=(l.sites[x.target]?.stock[x.resource_id]??0)+reservedInbound(l,x.target,x.resource_id);
        if(target>=x.minimum||!ownBuilding(s,x.source)||!ownBuilding(s,x.target))continue;
        const amount=Math.min(x.batch,x.minimum-target,storageCapacity(c,s,x.target,x.resource_id)-target,(l.sites[x.source]?.stock[x.resource_id]??0)-x.reserve);
        if(amount<1){r.reason='materials';continue;}
        if(opPath(c,s,startPoint(c,s,x.source),x.target)===null){r.reason='route';continue;}
        const decision=logisticsCommand(c,s,{kind:'route',seq:1,source:x.source,target:x.target,resource_id:x.resource_id,amount,reserve:x.reserve});if(!decision.ok){r.reason=decision.reason;continue;}
        if(!canPay(x.cost)||!pay(c,s,x.target,x.cost)){r.reason='budget';continue;}
        // The real route reducer validated stock capacity and references. Use
        // a reserved autonomous identifier, never the player's journal seq.
        decision.logistics.routes[decision.logistics.routes.length-1].id=key;s.logistics=decision.logistics;r.spent+=x.cost;r.orders++;
      }else if(entry.kind==='purchase'&&s.logistics){
        const x=entry.rule,offer=c.civic?.offers.find(o=>o.id===x.offer);if(!offer)continue;
        const stock=(s.logistics.sites[x.building]?.stock[offer.resource_id]??0)+reservedInbound(s.logistics,x.building,offer.resource_id);
        if(stock>=x.minimum||!ownBuilding(s,x.building))continue;
        const price=marketPrice(c,s,offer),site=o.sites?.find(site=>site.id===b.site);
        if(price>x.max_price||!canPay(price)||site?.budget!==undefined&&(state.expenses[site.id]??0)+price>site.budget){r.reason='budget';continue;}
        const decision=tradeCommand(c,s,{kind:'trade',seq:1,offer:offer.id,site:x.building});
        if(!decision.ok){r.reason=decision.reason;continue;}
        // An external purchase is debited by the existing supplier/market
        // reducer; the filial ledger records the same payment, not a second debit.
        Object.assign(s,decision.state);state.expenses[b.site]=(state.expenses[b.site]??0)+price;r.spent+=price;r.purchases++;
      }
    }
  }
}
export function readBranches(v:unknown,c?:StrategyConfig):boolean{
  if(!opObject(v)||Object.keys(v).length>16)return false;
  const d=c&&opConfig(c)?.branches;if(c&&(!d||d.length!==Object.keys(v).length||d.some(r=>!Object.hasOwn(v,r.id))))return false;
  return Object.entries(v).every(([id,row])=>opId(id)&&opObject(row)&&Object.keys(row).length===6&&opInteger(row['next'],0,120000)&&opInteger(row['spent'],0,10000000)&&opInteger(row['staffMoves'],0,100000)&&opInteger(row['orders'],0,100000)&&opInteger(row['purchases'],0,100000)&&(row['reason']===null||typeof row['reason']==='string'&&row['reason'].length<=48)&&(!d||Number(row['spent'])<=d.find(x=>x.id===id)!.budget));
}
