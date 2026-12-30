import type {StrategyConfig,StrategyState} from './simulation';
import type {OpsAction,OpsCalendar,OpsEventRun,OpsNeed,OpsStaff,OpsTask,OpsTaskRun,OpsWorker} from './operations.types';
import {canTakeStock,cloneStrategyForOps,opConfig,opPath,opState,ownBuilding,pay,returnStock,startPoint,takeStock} from './operations.shared';
import {opsUtilityReady} from './operations.utility';

function staffDef(c:StrategyConfig,w:OpsWorker):OpsStaff|undefined{return opConfig(c)?.staff?.find(d=>d.id===w.id);}
export function onShift(c:StrategyConfig,s:StrategyState,w:OpsWorker):boolean{
  const d=staffDef(c,w);if(!d)return false;
  const time=s.tick%(opConfig(c)?.day_ticks??1200);
  return d.shifts.some(shift=>time>=shift.start&&time<shift.end&&!(shift.breaks??[]).some(b=>time>=b.start&&time<b.end));
}
export function workerReady(c:StrategyConfig,s:StrategyState,w:OpsWorker):boolean{
  return onShift(c,s,w)&&w.paid&&!w.carriedBy&&w.fatigue<(staffDef(c,w)?.max_fatigue??1000)&&!w.training&&!w.path.length&&!!ownBuilding(s,w.site);
}
function qualifies(c:StrategyConfig,w:OpsWorker,n:OpsNeed):boolean{return staffDef(c,w)?.role===n.role&&(!n.qualification||w.qualifications.includes(n.qualification));}
export function availableStaffForService(c:StrategyConfig,s:StrategyState,site:string,role:string):number{
  return opState(s)?.workers.filter(w=>w.site===site&&!w.reservedBy&&workerReady(c,s,w)&&qualifies(c,w,{role,count:1})).length??0;
}
function choose(c:StrategyConfig,s:StrategyState,site:string,needs:readonly OpsNeed[],allowTravel:boolean,explicit?:readonly string[],owner?:string,excluded?:ReadonlySet<string>):OpsWorker[]|null{
  const roster=opState(s)?.workers??[],picked:OpsWorker[]=[];
  if(explicit&&new Set(explicit).size!==explicit.length)return null;
  for(const need of [...needs].sort((a,b)=>Number(!!b.qualification)-Number(!!a.qualification))){
    const candidates=roster.filter(w=>(!w.reservedBy||w.reservedBy===owner)&&workerReady(c,s,w)&&qualifies(c,w,need)&&!picked.includes(w)&&(!explicit||explicit.includes(w.id))&&!excluded?.has(w.id)&&(w.site===site||allowTravel))
      .map(w=>({w,path:w.site===site?[]:opPath(c,s,w,site)})).filter((x):x is {w:OpsWorker;path:NonNullable<typeof x.path>}=>!!x.path)
      .sort((a,b)=>Number(b.w.reservedBy===owner)-Number(a.w.reservedBy===owner)||a.path.length-b.path.length||a.w.id.localeCompare(b.w.id));
    if(candidates.length<need.count)return null;
    picked.push(...candidates.slice(0,need.count).map(x=>x.w));
  }
  return explicit&&picked.length!==explicit.length?null:picked;
}
function bindWorkers(c:StrategyConfig,s:StrategyState,site:string,needs:readonly OpsNeed[],owner:string,travel=false,explicit?:readonly string[]):OpsWorker[]|null{
  if(!ownBuilding(s,site))return null;
  if(!needs.length)return [];
  const selected=choose(c,s,site,needs,travel,explicit);if(!selected)return null;
  for(const w of selected){
    w.reservedBy=owner;
    if(w.site!==site){w.path=opPath(c,s,w,site)??[];w.nextMove=s.tick+(staffDef(c,w)?.move_ticks??5);w.site=site;}
  }
  return selected;
}
/** Atomic shift replacement: keep the current qualified/on-shift crew if
 * possible; only change ownership after a complete replacement set exists. */
export function replaceCrew(c:StrategyConfig,s:StrategyState,site:string,needs:readonly OpsNeed[],owner:string,travel:boolean):OpsWorker[]|null{
  const o=opState(s);if(!o||!ownBuilding(s,site))return null;
  const selected=choose(c,s,site,needs,travel,undefined,owner);if(!selected)return null;
  for(const w of o.workers.filter(w=>w.reservedBy===owner&&!selected.includes(w))){
    w.reservedBy=null;w.carriedBy=null;
    if(w.site!==w.home){const path=opPath(c,s,w,w.home);if(path){w.path=path;w.site=w.home;w.nextMove=s.tick+(staffDef(c,w)?.move_ticks??5);}}
  }
  for(const w of selected){
    w.reservedBy=owner;
    if(w.site!==site){w.path=opPath(c,s,w,site)??[];w.site=site;w.nextMove=s.tick+(staffDef(c,w)?.move_ticks??5);}
  }
  return selected;
}
/** Opt-in overlap handover. A complete incoming crew is reserved and walks
 * to the site while outgoing staff retain their reservation. Only after the
 * configured on-site overlap (or interrupted takeover) are they released. */
export function handoverCrew(c:StrategyConfig,s:StrategyState,site:string,needs:readonly OpsNeed[],owner:string,travel:boolean):{ready:boolean;workers:string[]}{
  const o=opState(s)!,buffer=opConfig(c)?.handover_ticks??0,expected=needs.reduce((n,r)=>n+r.count,0);
  const own=()=>o.workers.filter(w=>w.reservedBy===owner);
  if(!buffer){if(!staffReservationReady(c,s,owner,expected))replaceCrew(c,s,site,needs,owner,travel);return {ready:staffReservationReady(c,s,owner,expected),workers:own().map(w=>w.id)};}
  const atSite=(ids:readonly string[])=>ids.length>=expected&&ids.every(id=>{const w=o.workers.find(w=>w.id===id);return !!w&&w.reservedBy===owner&&w.site===site&&workerReady(c,s,w);});
  const handovers=o.handovers??(o.handovers=[]);let h=handovers.find(r=>r.owner===owner);
  const release=(w:OpsWorker)=>{w.reservedBy=null;w.carriedBy=null;if(w.site!==w.home){const p=opPath(c,s,w,w.home);if(p){w.path=p;w.site=w.home;w.nextMove=s.tick+(staffDef(c,w)?.move_ticks??5);}}};
  if(h){
    const incoming=h.incoming.map(id=>o.workers.find(w=>w.id===id)!).filter(Boolean);
    // If a substitute loses shift/qualification/wages before takeover, discard
    // only its reservation and retry with current crew intact.
    if(incoming.some(w=>!onShift(c,s,w)||!w.paid||w.fatigue>=(staffDef(c,w)?.max_fatigue??1000))){
      for(const w of incoming)if(!h.outgoing.includes(w.id))release(w);
      o.handovers=handovers.filter(x=>x!==h);h=undefined;
    }else{
      const ready=atSite(h.incoming);if(ready)h.remaining--;
      if(h.remaining<=0){
        for(const w of own().filter(w=>!h!.incoming.includes(w.id)))release(w);
        o.handovers=handovers.filter(x=>x!==h);return {ready:true,workers:h.incoming};
      }
      return {ready:atSite(h.outgoing),workers:own().map(w=>w.id)};
    }
  }
  const old=own(),ids=old.map(w=>w.id);
  if(!expected)return {ready:true,workers:ids};
  const soon=(w:OpsWorker)=>{const time=s.tick%(opConfig(c)?.day_ticks??1200),shift=staffDef(c,w)?.shifts.find(r=>time>=r.start&&time<r.end);return !workerReady(c,s,w)||!shift||Math.min(shift.end,...(shift.breaks??[]).filter(r=>r.start>=time).map(r=>r.start))-time<=buffer;};
  if(old.some(soon)||!atSite(ids)){
    // Retain still-valid qualified crew, replacing only expiring members.
    const expired=new Set(old.filter(soon).map(w=>w.id));
    const selected=choose(c,s,site,needs,travel,undefined,owner,expired);
    if(selected&&selected.some(w=>!ids.includes(w.id))){
      for(const w of selected){w.reservedBy=owner;if(w.site!==site){w.path=opPath(c,s,w,site)??[];w.site=site;w.nextMove=s.tick+(staffDef(c,w)?.move_ticks??5);}}
      o.handovers!.push({owner,site,outgoing:ids,incoming:selected.map(w=>w.id),remaining:buffer});
    }
  }
  return {ready:atSite(ids),workers:own().map(w=>w.id)};
}
export function reserveStaffForService(c:StrategyConfig,s:StrategyState,site:string,role:string,count:number,owner:string):StrategyState|null{
  const next=cloneStrategyForOps(s);return bindWorkers(c,next,site,[{role,count}],owner)?next:null;
}
export function releaseWorkers(c:StrategyConfig|undefined,s:StrategyState,owner:string,returnHome=false):void{
  const o=opState(s);if(!o)return;
  if(o.handovers)o.handovers=o.handovers.filter(h=>h.owner!==owner);
  for(const w of o.workers.filter(w=>w.reservedBy===owner)){
    w.reservedBy=null;w.carriedBy=null;
    if(returnHome&&c&&w.site!==w.home){
      const path=opPath(c,s,w,w.home);
      if(path){w.path=path;w.site=w.home;w.nextMove=s.tick+(staffDef(c,w)?.move_ticks??5);}
    }
  }
}
export function releaseStaffForService(s:StrategyState,owner:string):StrategyState{
  if(!opState(s)?.workers.some(w=>w.reservedBy===owner))return s;
  const next=cloneStrategyForOps(s);releaseWorkers(undefined,next,owner);return next;
}
export function staffReservationReady(c:StrategyConfig,s:StrategyState,owner:string,expected:number):boolean{
  const crew=opState(s)?.workers.filter(w=>w.reservedBy===owner)??[];
  return crew.length>=expected&&crew.every(w=>workerReady(c,s,w));
}
export function initializeStaff(c:StrategyConfig,s:StrategyState):OpsWorker[]{
  return (opConfig(c)?.staff??[]).map(d=>({id:d.id,...startPoint(c,s,d.home),site:d.home,home:d.home,qualifications:[...(d.qualifications??[])],
    reservedBy:null,carriedBy:null,fatigue:0,paid:true,payDue:d.pay_ticks??(opConfig(c)?.day_ticks??1200),path:[],nextMove:0,training:null}));
}
export function advanceStaff(c:StrategyConfig,s:StrategyState):void{
  const o=opState(s);if(!o)return;
  for(const w of o.workers){
    const d=staffDef(c,w)!;const shift=onShift(c,s,w);
    if(!w.carriedBy&&w.path.length&&w.nextMove<=s.tick&&(shift||!!opConfig(c)?.handover_ticks&&!w.reservedBy&&w.site===w.home)){
      // A building may be demolished while a person is walking. Re-evaluate the route from the precise current cell.
      const path=opPath(c,s,w,w.site);
      if(path){const step=path[0];if(step){w.x=step.x;w.y=step.y;}w.path=path.slice(1);w.nextMove=s.tick+(d.move_ticks??5);}
    }
    if(shift&&w.payDue<=s.tick){w.paid=pay(c,s,w.site,d.wage??0);w.payDue=s.tick+(d.pay_ticks??(opConfig(c)?.day_ticks??1200));}
    if(w.reservedBy&&shift&&!w.path.length)w.fatigue=Math.min(1000,w.fatigue+(s.tick%20===0?2:0));
    else w.fatigue=Math.max(0,w.fatigue-(s.tick%10===0?2:0));
    if(w.training&&shift&&w.paid){
      w.training.remaining--;
      if(w.training.remaining<=0){if(!w.qualifications.includes(w.training.qualification))w.qualifications.push(w.training.qualification);w.training=null;w.reservedBy=null;}
    }
  }
}
export function initializeTasks(c:StrategyConfig):OpsTaskRun[]{
  return (opConfig(c)?.tasks??[]).map(d=>({id:d.id,phase:d.release_tick>0?'pending':'open',reason:null,workers:[],vehicle:null,materials:[],remaining:d.duration_ticks,path:[],nextMove:0,completed:null}));
}
function taskDef(c:StrategyConfig,id:string):OpsTask|undefined{return opConfig(c)?.tasks?.find(t=>t.id===id);}
function taskOwner(id:string):string{return 'task:'+id;}
function taskPrecondition(c:StrategyConfig,s:StrategyState,d:OpsTask):string|null{
  if(s.tick<d.release_tick)return 'time';
  if(d.deadline_tick!==undefined&&s.tick>d.deadline_tick)return 'deadline';
  if(!ownBuilding(s,d.site)||!ownBuilding(s,d.source??d.site))return 'building';
  if((d.requires??[]).some(id=>opState(s)?.tasks.find(x=>x.id===id)?.phase!=='done'))return 'dependency';
  if(d.utility!==false&&!opsUtilityReady(s,d.site))return 'utility';
  if(!canTakeStock(s,d.source??d.site,d.materials??[]))return 'materials';
  return null;
}
export function dispatchTask(c:StrategyConfig,s:StrategyState,id:string,explicit?:readonly string[]):string|null{
  const o=opState(s),d=taskDef(c,id),t=o?.tasks.find(x=>x.id===id);
  if(!o||!d||!t||!['open','blocked','pending'].includes(t.phase)||t.workers.length||t.materials.length)return 'task';
  const pre=taskPrecondition(c,s,d);if(pre){t.reason=pre;t.phase='blocked';return pre;}
  const vehicle=d.vehicle?o.vehicles.find(v=>v.id===d.vehicle):undefined;
  const vehicleDef=opConfig(c)?.vehicles?.find(v=>v.id===d.vehicle);
  if(d.vehicle&&(!vehicle||!vehicleDef||vehicle.reservedBy||vehicle.phase!=='idle'||vehicleDef.capacity<d.staff.reduce((n,x)=>n+x.count,0))){t.reason='vehicle';t.phase='blocked';return 'vehicle';}
  const path=vehicle?opPath(c,s,vehicle,d.site):[];
  if(!path){t.reason='route';t.phase='blocked';return 'route';}
  const selected=bindWorkers(c,s,vehicle?.station??d.site,d.staff,taskOwner(id),true,explicit);
  if(!selected){t.reason='staff';t.phase='blocked';return 'staff';}
  if(!takeStock(s,d.source??d.site,d.materials??[])){releaseWorkers(c,s,taskOwner(id),true);return 'materials';}
  t.workers=selected.map(w=>w.id);t.materials=(d.materials??[]).map(m=>({...m}));t.phase='reserved';t.reason=null;t.vehicle=vehicle?.id??null;
  if(vehicle){vehicle.reservedBy=taskOwner(id);vehicle.phase='reserved';vehicle.path=[];vehicle.nextMove=s.tick+(vehicleDef?.move_ticks??5);}
  return null;
}
function freeTask(c:StrategyConfig,s:StrategyState,t:OpsTaskRun,refund:boolean):boolean{
  const o=opState(s)!,d=taskDef(c,t.id)!;
  // The material physically belongs to the source site. If that site no longer exists,
  // the escrow is lost rather than stranding the staff reservation forever.
  if(refund&&ownBuilding(s,d.source??d.site)&&!returnStock(c,s,d.source??d.site,t.materials))return false;
  releaseWorkers(c,s,taskOwner(t.id),true);
  const vehicle=o.vehicles.find(v=>v.id===t.vehicle);
  if(vehicle){
    vehicle.reservedBy=null;
    const def=opConfig(c)?.vehicles?.find(v=>v.id===vehicle.id);
    const home=def?.home??vehicle.station,path=opPath(c,s,vehicle,home);
    vehicle.station=home;vehicle.path=path??[];vehicle.phase=path===null||path.length?'returning':'idle';vehicle.reason=path===null?'route':null;
    vehicle.nextMove=s.tick+(def?.move_ticks??5);
  }
  t.workers=[];t.materials=[];t.vehicle=null;return true;
}
export function cancelTask(c:StrategyConfig,s:StrategyState,id:string):string|null{
  const t=opState(s)?.tasks.find(v=>v.id===id);
  if(!t||t.phase==='done'||t.phase==='cancelled')return 'task';
  if(!freeTask(c,s,t,true))return 'full';
  t.phase='cancelled';t.reason=null;return null;
}
export function advanceTasks(c:StrategyConfig,s:StrategyState):void{
  const o=opState(s);if(!o)return;
  const ordered=[...o.tasks].sort((a,b)=>{
    const x=taskDef(c,a.id)!,y=taskDef(c,b.id)!;
    return ((b.escalated?(y.escalated_priority??100):y.priority)-(a.escalated?(x.escalated_priority??100):x.priority))||((x.deadline_tick??Infinity)-(y.deadline_tick??Infinity))||a.id.localeCompare(b.id);
  });
  for(const t of ordered){
    const d=taskDef(c,t.id)!;
    if(t.phase==='done'||t.phase==='cancelled')continue;
    if(d.deadline_tick!==undefined&&s.tick>d.deadline_tick){
      if(freeTask(c,s,t,true)){t.phase='cancelled';t.reason='deadline';}else{t.phase='blocked';t.reason='full';}
      continue;
    }
    if(t.phase==='pending'&&s.tick>=d.release_tick)t.phase='open';
    if(d.escalate_after_ticks!==undefined&&['open','blocked','pending'].includes(t.phase)&&!t.workers.length&&s.tick>=d.release_tick){t.waitSince??=s.tick;if(s.tick-t.waitSince>=d.escalate_after_ticks)t.escalated=true;}
    if(['open','blocked'].includes(t.phase)&&!t.workers.length&&!t.materials.length&&!t.vehicle){
      if(d.auto!==false&&s.tick>=d.release_tick)dispatchTask(c,s,t.id);continue;
    }
    if(!['reserved','travel','onsite','work','blocked'].includes(t.phase))continue;
    const workers=o.workers.filter(w=>w.reservedBy===taskOwner(t.id));
    const vehicle=o.vehicles.find(v=>v.id===t.vehicle);
    if(vehicle){
      const inVehicle=workers.some(w=>w.carriedBy===vehicle.id);
      if(!inVehicle&&vehicle.station!==d.site){
        if(workers.some(w=>w.path.length)||workers.some(w=>!workerReady(c,s,w))){t.phase='travel';t.reason='rendezvous';continue;}
        const path=opPath(c,s,vehicle,d.site);if(!path){t.phase='blocked';t.reason='route';continue;}
        vehicle.path=path;vehicle.station=d.site;vehicle.nextMove=s.tick+(opConfig(c)?.vehicles?.find(v=>v.id===vehicle.id)?.move_ticks??5);
        for(const w of workers){w.carriedBy=vehicle.id;w.site=d.site;w.x=vehicle.x;w.y=vehicle.y;}
      }
      if(vehicle.path.length&&vehicle.nextMove<=s.tick){
        const path=opPath(c,s,vehicle,d.site);
        if(path){const point=path[0];if(point){vehicle.x=point.x;vehicle.y=point.y;}vehicle.path=path.slice(1);vehicle.nextMove=s.tick+(opConfig(c)?.vehicles?.find(v=>v.id===vehicle.id)?.move_ticks??5);}
        for(const w of workers.filter(w=>w.carriedBy===vehicle.id)){w.x=vehicle.x;w.y=vehicle.y;}
      }
      if(!vehicle.path.length)for(const w of workers.filter(w=>w.carriedBy===vehicle.id))w.carriedBy=null;
    }
    if((!o.handovers?.some(h=>h.owner===taskOwner(t.id))||!!vehicle)&&(workers.some(w=>w.path.length||w.carriedBy)||vehicle?.path.length)){t.phase='travel';t.reason='travel';continue;}
    const amount=d.staff.reduce((n,r)=>n+r.count,0);
    let ready=staffReservationReady(c,s,taskOwner(t.id),amount);
    if(d.replace_staff&&opConfig(c)?.handover_ticks){const handover=handoverCrew(c,s,d.site,d.staff,taskOwner(t.id),true);ready=handover.ready;t.workers=handover.workers;}
    else if(!ready&&d.replace_staff){const team=replaceCrew(c,s,d.site,d.staff,taskOwner(t.id),true);if(team){t.workers=team.map(w=>w.id);if(team.some(w=>w.path.length)){t.phase='travel';t.reason='replacement';continue;}}ready=staffReservationReady(c,s,taskOwner(t.id),amount);}
    if(!ready||!ownBuilding(s,d.site)||d.utility!==false&&!opsUtilityReady(s,d.site)){t.phase='blocked';t.reason=o.handovers?.some(h=>h.owner===taskOwner(t.id))?'handover':'staff_or_utility';continue;}
    if(t.phase==='reserved'||t.phase==='travel'){t.phase='onsite';t.reason=null;continue;}
    t.phase='work';t.reason=null;t.remaining--;
    if(t.remaining<=0){freeTask(c,s,t,false);t.phase='done';t.completed=s.tick;}
  }
}
export function initializeCalendar(c:StrategyConfig):OpsEventRun[]{
  return (opConfig(c)?.calendar??[]).map(d=>eventRun(d,0,opConfig(c)?.calendar_plan?[]:undefined));
}
function eventRun(d:OpsCalendar,n:number,completedRuns?:OpsEventRun['completedRuns']):OpsEventRun{return {id:d.id,occurrence:n,planned:d.start_tick+n*(d.repeat_ticks??0),phase:'scheduled',actualStart:null,actualEnd:null,remaining:d.setup_ticks,workers:[],materials:[],reason:null,...(completedRuns?{completedRuns,prepared:false}:{})};}
function eventOwner(t:OpsEventRun):string{return 'calendar:'+t.id+':'+t.occurrence;}
const duration=(d:OpsCalendar,phase:string):number=>phase==='setup'?d.setup_ticks:phase==='open'?d.open_ticks:phase==='teardown'?d.teardown_ticks:d.followup_ticks??0;
export function cancelCalendar(c:StrategyConfig,s:StrategyState,id:string):string|null{
  const o=opState(s)!,t=o.calendar.find(x=>x.id===id),d=opConfig(c)?.calendar?.find(x=>x.id===id);
  if(!t||!d||t.phase==='done'||t.phase==='cancelled')return 'event';
  if(ownBuilding(s,d.site)&&!returnStock(c,s,d.site,t.materials))return 'full';
  releaseWorkers(c,s,eventOwner(t),true);t.workers=[];t.materials=[];t.phase='cancelled';t.actualEnd=s.tick;if(t.prepared!==undefined)t.prepared=false;return null;
}
export function advanceCalendar(c:StrategyConfig,s:StrategyState):void{
  const o=opState(s);if(!o)return;
  for(let i=0;i<o.calendar.length;i++){
    let t=o.calendar[i];const d=opConfig(c)?.calendar?.find(x=>x.id===t.id);if(!d)continue;
    if(t.phase==='done'||t.phase==='cancelled'){
      const total=d.occurrences??1;
      if(t.occurrence+1<total&&d.repeat_ticks&&s.tick>=d.start_tick+(t.occurrence+1)*d.repeat_ticks){t=eventRun(d,t.occurrence+1,t.completedRuns);o.calendar[i]=t;}
      else continue;
    }
    if(t.phase==='scheduled'||t.phase==='conflict'||t.phase==='blocked'&&t.actualStart===null){
      const planned=!!opConfig(c)?.calendar_plan,lead=planned?d.lead_ticks??0:0;
      if(s.tick<t.planned-lead)continue;
      const req=(d.requires??[]).map(id=>o.calendar.find(v=>v.id===id));
      const ends=planned?req.map(x=>{const def=opConfig(c)?.calendar?.find(v=>v.id===x?.id);const occurrence=Math.min(t.occurrence,(def?.occurrences??1)-1);return x?.completedRuns?.find(r=>r.occurrence===occurrence)?.end??null;}):req.map(x=>x?.phase==='done'?x.actualEnd:null);
      if(ends.some(x=>x===null||x===undefined)){
        if(s.tick>=t.planned)t.phase=d.fixed?'conflict':'blocked';t.reason='dependency';continue;
      }
      const earliest=Math.max(t.planned,...ends.map(x=>(x??0)+(d.buffer_ticks??0)));
      if(s.tick<earliest&&earliest>t.planned){if(d.fixed&&s.tick>=t.planned){t.phase='conflict';t.reason='buffer';}else if(!d.fixed)t.planned=earliest;continue;}
      if(d.fixed&&s.tick>Math.max(1,t.planned)){t.phase='conflict';t.reason='late';continue;}
      if(!t.prepared){
        if(!opsUtilityReady(s,d.site)||!canTakeStock(s,d.site,d.materials??[])){if(s.tick>=t.planned)t.phase='blocked';t.reason='materials_or_utility';continue;}
        const crew=bindWorkers(c,s,d.site,d.staff??[],eventOwner(t),!!lead);
        if(!crew){if(s.tick>=t.planned)t.phase='blocked';t.reason='staff';continue;}
        if(!planned){if(!pay(c,s,d.site,d.budget??0)){releaseWorkers(c,s,eventOwner(t));t.phase='blocked';t.reason='budget';continue;}
          takeStock(s,d.site,d.materials??[]);t.materials=(d.materials??[]).map(x=>({...x}));t.workers=crew.map(w=>w.id);}
        else{takeStock(s,d.site,d.materials??[]);t.materials=(d.materials??[]).map(x=>({...x}));t.workers=crew.map(w=>w.id);t.prepared=true;t.reason='prepared';}
      }
      if(s.tick<t.planned)continue;
      if(planned){
        const expected=(d.staff??[]).reduce((n,r)=>n+r.count,0);
        let ready=staffReservationReady(c,s,eventOwner(t),expected);
        if(!ready&&d.replace_staff&&!o.workers.some(w=>w.reservedBy===eventOwner(t)&&w.path.length)){const team=handoverCrew(c,s,d.site,d.staff??[],eventOwner(t),true);t.workers=team.workers;ready=team.ready;}
        if(!ready||!opsUtilityReady(s,d.site)){t.phase=d.fixed?'conflict':'blocked';t.reason='staff_or_utility';continue;}
        if(!pay(c,s,d.site,d.budget??0)){t.phase=d.fixed?'conflict':'blocked';t.reason='budget';continue;}
      }
      t.actualStart=s.tick;t.phase='setup';t.remaining=d.setup_ticks;t.reason=null;
    }
    if(t.actualStart===null)continue;
    const need=(d.staff??[]).reduce((n,r)=>n+r.count,0);
    let ready=staffReservationReady(c,s,eventOwner(t),need);
    if(d.replace_staff&&opConfig(c)?.handover_ticks){const handover=handoverCrew(c,s,d.site,d.staff??[],eventOwner(t),true);ready=handover.ready;t.workers=handover.workers;}
    else if(!ready&&d.replace_staff){const team=replaceCrew(c,s,d.site,d.staff??[],eventOwner(t),false);if(team)t.workers=team.map(w=>w.id);ready=staffReservationReady(c,s,eventOwner(t),need);}
    if(!ready||!opsUtilityReady(s,d.site)){t.reason=o.handovers?.some(h=>h.owner===eventOwner(t))?'handover':'staff_or_utility';continue;}
    t.reason=null;t.remaining--;
    while(t.remaining<=0&&['setup','open','teardown','followup'].includes(t.phase)){
      const next:OpsEventRun['phase']=t.phase==='setup'?'open':t.phase==='open'?'teardown':t.phase==='teardown'?'followup':'done';
      t.phase=next;
      if(next==='done'){t.actualEnd=s.tick;if(t.completedRuns)t.completedRuns.push({occurrence:t.occurrence,end:s.tick});releaseWorkers(c,s,eventOwner(t),true);t.workers=[];t.materials=[];if(t.prepared!==undefined)t.prepared=false;break;}
      t.remaining=duration(d,next);
    }
  }
}
export function staffAction(c:StrategyConfig,s:StrategyState,a:OpsAction):string|null|undefined{
  const o=opState(s)!;
  switch(a.type){
    case 'dispatch':return dispatchTask(c,s,a.task,a.workers);
    case 'cancel_task':return cancelTask(c,s,a.task);
    case 'staff_site':{
      const w=o.workers.find(x=>x.id===a.worker);if(!w||w.reservedBy||!workerReady(c,s,w))return 'staff';
      const path=opPath(c,s,w,a.site);if(!path)return 'route';w.site=a.site;w.home=a.site;w.path=path;w.nextMove=s.tick+(staffDef(c,w)?.move_ticks??5);return null;
    }
    case 'train':{
      const w=o.workers.find(x=>x.id===a.worker);if(!w||w.reservedBy||!workerReady(c,s,w)||w.qualifications.includes(a.qualification)||!opConfig(c)?.qualifications?.includes(a.qualification))return 'staff';
      const course=opConfig(c)?.training?.find(t=>t.qualification===a.qualification&&(!t.roles||t.roles.includes(staffDef(c,w)!.role)));
      if(!course)return 'training';if(!pay(c,s,w.site,course.cost))return 'budget';
      w.training={qualification:a.qualification,remaining:course.duration_ticks};w.reservedBy='training:'+w.id;return null;
    }
    case 'calendar_delay':{
      const t=o.calendar.find(x=>x.id===a.event);if(!t||!['scheduled','conflict','blocked'].includes(t.phase)||t.actualStart!==null||a.tick<s.tick)return 'event';
      t.planned=a.tick;t.phase='scheduled';t.reason=null;return null;
    }
    case 'calendar_cancel':return cancelCalendar(c,s,a.event);
    default:return undefined;
  }
}
export function bindProductionStaff(c:StrategyConfig,s:StrategyState,site:string,needs:readonly OpsNeed[],owner:string):OpsWorker[]|null{
  return bindWorkers(c,s,site,needs,owner);
}
