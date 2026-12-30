import type {ManagementConfig,ManagementState,Visitor,VisitorArrival} from './management';
/** An admitted entry holding-area cohort of anonymous, intact groups. Never a
 * ticket holder, reservation, split family, walking guest, or assigned job. The
 * contiguous ranges reserve every identity before detail is materialized. */
export interface VisitorCohort {arrival:string;tick:number;groups:number;firstId:number;firstGroup:number;size:number}
export function cohortGuests(m:ManagementState):number{return (m.cohorts??[]).reduce((n,c)=>n+c.groups*c.size,0);}
export function canCohort(d:ManagementConfig,a:VisitorArrival):boolean{
  return !!d.analytics?.active_cohort_groups&&d.analytics.detail==='statistical'&&!a.reservation&&
    d.profiles.find(p=>p.id===a.profile)?.group_policy!=='split_reunite';
}
export function admitCohort(d:ManagementConfig,m:ManagementState,a:VisitorArrival,tick:number):boolean{
  if(!m.cohorts||!canCohort(d,a)||m.cohorts.reduce((n,r)=>n+r.groups,0)>=(d.analytics?.active_cohort_groups??0))return false;
  const last=m.cohorts.at(-1),firstId=m.nextId,firstGroup=m.nextGroup;
  if(last?.arrival===a.id&&last.tick===tick&&last.firstId+last.groups===firstId&&last.firstGroup+last.groups===firstGroup)last.groups++;
  else if(m.cohorts.length<512)m.cohorts.push({arrival:a.id,tick,groups:1,firstId,firstGroup,size:a.size});
  else return false;
  m.nextId++;m.nextGroup++;m.arrived+=a.size;return true;
}
export function materializeCohorts(d:ManagementConfig,m:ManagementState,tick:number):void{
  if(!m.cohorts?.length)return;
  // Expiry is independent of head-of-line capacity. Original admission time,
  // identity, needs and budget survive; aggregate groups cannot own resources.
  m.cohorts=m.cohorts.filter(row=>{
    const a=d.arrivals.find(a=>a.id===row.arrival)!,p=d.profiles.find(p=>p.id===a.profile)!;
    if(tick-row.tick>p.patience_ticks){m.departed+=row.groups*row.size;return false;}return true;
  });
  while(m.cohorts.length&&m.visitors.length<(d.max_active??100)){
    const row=m.cohorts[0],a=d.arrivals.find(a=>a.id===row.arrival)!,p=d.profiles.find(p=>p.id===a.profile)!;
    const every=d.decision_ticks??10,elapsedSteps=Math.floor((tick-1)/every)-Math.floor((row.tick-1)/every);
    const v:Visitor={id:row.firstId,group:row.firstGroup,profile:p.id,size:row.size,x:a.entry.x,y:a.entry.y,budget:p.budget*row.size,
      needs:p.needs.map(n=>Math.max(0,Math.min(n.max,n.initial+elapsedSteps*n.rate))),phase:'seek',target:null,queuedAt:row.tick,nextMove:tick,nextDecision:tick,boundUntil:tick,
      visits:0,idleSince:row.tick,tickets:[],zones:[],reservation:null,avoidOffer:null,reason:'entry_buffer'};
    m.visitors.push(v);row.firstId++;row.firstGroup++;if(--row.groups===0)m.cohorts.shift();
  }
}
/** Strict non-overlap of every reserved identity interval, not merely totals. */
export function validCohorts(m:ManagementState,d?:ManagementConfig):boolean{
  if(m.cohorts===undefined)return !d?.analytics?.active_cohort_groups;
  if(!Array.isArray(m.cohorts)||m.cohorts.length>512||d&&!d.analytics?.active_cohort_groups)return false;
  const ranges=(key:'firstId'|'firstGroup')=>m.cohorts!.map(r=>[r[key],r[key]+r.groups-1]).sort((a,b)=>a[0]-b[0]);
  const nat=(n:unknown,min:number,max:number)=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max;
  if(!m.cohorts.every(r=>!!r&&Object.keys(r).length===6&&typeof r.arrival==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(r.arrival)&&nat(r.tick,0,6000)&&nat(r.groups,1,10000)&&nat(r.size,1,20)&&nat(r.firstId,1,10000000)&&nat(r.firstGroup,1,10000000)&&r.firstId+r.groups<=m.nextId&&r.firstGroup+r.groups<=m.nextGroup&&
    (!d||d.arrivals.some(a=>a.id===r.arrival&&a.size===r.size&&canCohort(d,a)))))return false;
  const ids=ranges('firstId'),groups=ranges('firstGroup');
  const disjoint=(r:number[][])=>r.every((v,i)=>!i||v[0]>r[i-1][1]);
  return disjoint(ids)&&disjoint(groups)&&m.cohorts.reduce((n,r)=>n+r.groups,0)<=(d?.analytics?.active_cohort_groups??10000)&&
    m.visitors.every(v=>!ids.some(([a,b])=>v.id>=a&&v.id<=b)&&!groups.some(([a,b])=>v.group>=a&&v.group<=b));
}
