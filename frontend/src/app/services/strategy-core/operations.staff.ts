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
function choose(c:StrategyConfig,s:StrategyState,site:string,needs:readonly OpsNeed[],allowTravel:boolean,explicit?:readonly string[],owner?:string):OpsWorker[]|null{
  const roster=opState(s)?.workers??[],picked:OpsWorker[]=[];
  if(explicit&&new Set(explicit).size!==explicit.length)return null;
  for(const need of [...needs].sort((a,b)=>Number(!!b.qualification)-Number(!!a.qualification))){
    const candidates=roster.filter(w=>(!w.reservedBy||w.reservedBy===owner)&&workerReady(c,s,w)&&qualifies(c,w,need)&&!picked.includes(w)&&(!explicit||explicit.includes(w.id))&&(w.site===site||allowTravel))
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
export function reserveStaffForService(c:StrategyConfig,s:StrategyState,site:string,role:string,count:number,owner:string):StrategyState|null{
  const next=cloneStrategyForOps(s);return bindWorkers(c,next,site,[{role,count}],owner)?next:null;
}
export function releaseWorkers(c:StrategyConfig|undefined,s:StrategyState,owner:string,returnHome=false):void{
  const o=opState(s);if(!o)return;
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
    if(!w.carriedBy&&w.path.length&&w.nextMove<=s.tick&&shift){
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
    return (y.priority-x.priority)||((x.deadline_tick??Infinity)-(y.deadline_tick??Infinity))||a.id.localeCompare(b.id);
  });
  for(const t of ordered){
    const d=taskDef(c,t.id)!;
    if(t.phase==='done'||t.phase==='cancelled')continue;
    if(d.deadline_tick!==undefined&&s.tick>d.deadline_tick){
      if(freeTask(c,s,t,true)){t.phase='cancelled';t.reason='deadline';}else{t.phase='blocked';t.reason='full';}
      continue;
    }
    if(t.phase==='pending'&&s.tick>=d.release_tick)t.phase='open';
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
    if(workers.some(w=>w.path.length||w.carriedBy)||vehicle?.path.length){t.phase='travel';t.reason='travel';continue;}
    const amount=d.staff.reduce((n,r)=>n+r.count,0);
    if(!staffReservationReady(c,s,taskOwner(t.id),amount)&&d.replace_staff){
      const team=replaceCrew(c,s,d.site,d.staff,taskOwner(t.id),true);if(team){t.workers=team.map(w=>w.id);if(team.some(w=>w.path.length)){t.phase='travel';t.reason='replacement';continue;}}
    }
    if(!staffReservationReady(c,s,taskOwner(t.id),amount)||!ownBuilding(s,d.site)||d.utility!==false&&!opsUtilityReady(s,d.site)){t.phase='blocked';t.reason='staff_or_utility';continue;}
    if(t.phase==='reserved'||t.phase==='travel'){t.phase='onsite';t.reason=null;continue;}
    t.phase='work';t.reason=null;t.remaining--;
    if(t.remaining<=0){freeTask(c,s,t,false);t.phase='done';t.completed=s.tick;}
  }
}
export function initializeCalendar(c:StrategyConfig):OpsEventRun[]{
  return (opConfig(c)?.calendar??[]).map(d=>eventRun(d,0));
}
function eventRun(d:OpsCalendar,n:number):OpsEventRun{return {id:d.id,occurrence:n,planned:d.start_tick+n*(d.repeat_ticks??0),phase:'scheduled',actualStart:null,actualEnd:null,remaining:d.setup_ticks,workers:[],materials:[],reason:null};}
function eventOwner(t:OpsEventRun):string{return 'calendar:'+t.id+':'+t.occurrence;}
const duration=(d:OpsCalendar,phase:string):number=>phase==='setup'?d.setup_ticks:phase==='open'?d.open_ticks:phase==='teardown'?d.teardown_ticks:d.followup_ticks??0;
export function cancelCalendar(c:StrategyConfig,s:StrategyState,id:string):string|null{
  const o=opState(s)!,t=o.calendar.find(x=>x.id===id),d=opConfig(c)?.calendar?.find(x=>x.id===id);
  if(!t||!d||t.phase==='done'||t.phase==='cancelled')return 'event';
  if(ownBuilding(s,d.site)&&!returnStock(c,s,d.site,t.materials))return 'full';
  releaseWorkers(c,s,eventOwner(t),true);t.workers=[];t.materials=[];t.phase='cancelled';t.actualEnd=s.tick;return null;
}
export function advanceCalendar(c:StrategyConfig,s:StrategyState):void{
  const o=opState(s);if(!o)return;
  for(let i=0;i<o.calendar.length;i++){
    let t=o.calendar[i];const d=opConfig(c)?.calendar?.find(x=>x.id===t.id);if(!d)continue;
    if(t.phase==='done'||t.phase==='cancelled'){
      const total=d.occurrences??1;
      if(t.occurrence+1<total&&d.repeat_ticks&&s.tick>=d.start_tick+(t.occurrence+1)*d.repeat_ticks){t=eventRun(d,t.occurrence+1);o.calendar[i]=t;}
      else continue;
    }
    if(t.phase==='scheduled'||t.phase==='conflict'||t.phase==='blocked'&&t.actualStart===null){
      if(s.tick<t.planned)continue;
      const req=(d.requires??[]).map(id=>o.calendar.find(v=>v.id===id));
      if(req.some(x=>x?.phase!=='done'||x.actualEnd===null)){
        t.phase=d.fixed?'conflict':'blocked';t.reason='dependency';continue;
      }
      const earliest=Math.max(t.planned,...req.map(x=>(x!.actualEnd??0)+(d.buffer_ticks??0)));
      if(s.tick<earliest){if(d.fixed){t.phase='conflict';t.reason='buffer';}else t.planned=earliest;continue;}
      if(d.fixed&&s.tick>Math.max(1,t.planned)){t.phase='conflict';t.reason='late';continue;}
      if(!opsUtilityReady(s,d.site)||!canTakeStock(s,d.site,d.materials??[])){t.phase='blocked';t.reason='materials_or_utility';continue;}
      const crew=bindWorkers(c,s,d.site,d.staff??[],eventOwner(t));
      if(!crew){t.phase='blocked';t.reason='staff';continue;}
      if(!pay(c,s,d.site,d.budget??0)){releaseWorkers(c,s,eventOwner(t));t.phase='blocked';t.reason='budget';continue;}
      takeStock(s,d.site,d.materials??[]);t.materials=(d.materials??[]).map(x=>({...x}));t.workers=crew.map(w=>w.id);t.actualStart=s.tick;t.phase='setup';t.remaining=d.setup_ticks;t.reason=null;
    }
    if(t.actualStart===null)continue;
    const need=(d.staff??[]).reduce((n,r)=>n+r.count,0);
    if(!staffReservationReady(c,s,eventOwner(t),need)&&d.replace_staff){const team=replaceCrew(c,s,d.site,d.staff??[],eventOwner(t),false);if(team)t.workers=team.map(w=>w.id);}
    if(!staffReservationReady(c,s,eventOwner(t),need)||!opsUtilityReady(s,d.site)){t.reason='staff_or_utility';continue;}
    t.reason=null;t.remaining--;
    while(t.remaining<=0&&['setup','open','teardown','followup'].includes(t.phase)){
      const next:OpsEventRun['phase']=t.phase==='setup'?'open':t.phase==='open'?'teardown':t.phase==='teardown'?'followup':'done';
      t.phase=next;
      if(next==='done'){t.actualEnd=s.tick;releaseWorkers(c,s,eventOwner(t),true);t.workers=[];t.materials=[];break;}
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
