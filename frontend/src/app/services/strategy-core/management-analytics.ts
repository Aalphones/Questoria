/** Optional demand ledger. No active ticket, booking, party or visitor is merged. */
export interface DemandWindow {start_tick:number;end_tick:number;percent:number;arrival?:string}
export interface MarketingCampaign {id:string;label:string;cost:number;duration_ticks:number;boost_percent:number;arrival?:string}
export interface ManagementAnalyticsConfig {period_ticks:number;backlog_groups?:number;active_cohort_groups?:number;detail?:'individual'|'grouped'|'statistical';windows?:DemandWindow[];campaigns?:MarketingCampaign[];reputation_weight?:number}
export interface DemandCounter {intent:number;budget:number;queue:number;served:number;revenue:number}
export interface DemandPeriod {start:number;planned:number;demand:number;admitted:number;denied:number;served:number;revenue:number;expense:number;refund:number}
export interface PendingDemand {arrival:string;tick:number;groups:number}
export interface ManagementAnalytics {pending:PendingDemand[];credit:Record<string,number>;active:Record<string,number>;periods:DemandPeriod[];offers:Record<string,DemandCounter>;planned:number;demand:number;reputation:number}
export function initialAnalytics(arrivals:string[],offers:string[]):ManagementAnalytics{return {pending:[],credit:Object.fromEntries(arrivals.map(id=>[id,0])),active:{},periods:[],offers:Object.fromEntries(offers.map(id=>[id,{intent:0,budget:0,queue:0,served:0,revenue:0}])),planned:0,demand:0,reputation:50};}
export function cloneAnalytics(a:ManagementAnalytics):ManagementAnalytics{return {...a,pending:a.pending.map(p=>({...p})),credit:{...a.credit},active:{...a.active},periods:a.periods.map(p=>({...p})),offers:Object.fromEntries(Object.entries(a.offers).map(([id,o])=>[id,{...o}]))};}
export function analyticsPeriod(a:ManagementAnalytics,config:ManagementAnalyticsConfig,tick:number):DemandPeriod{
 const start=Math.floor(tick/config.period_ticks)*config.period_ticks;let p=a.periods[a.periods.length-1];
 if(!p||p.start!==start){p={start,planned:0,demand:0,admitted:0,denied:0,served:0,revenue:0,expense:0,refund:0};a.periods.push(p);if(a.periods.length>24)a.periods.shift();}return p;
}
export function demandGroups(a:ManagementAnalytics,config:ManagementAnalyticsConfig,arrival:string,tick:number,size:number,reservation:boolean,sitePercent=100):number{
 // A promised reservation is never reduced or duplicated because of demand modifiers.
 const window=(config.windows??[]).filter(w=>tick>=w.start_tick&&tick<=w.end_tick&&(!w.arrival||w.arrival===arrival));
 const campaign=(config.campaigns??[]).filter(c=>(a.active[c.id]??0)>tick&&(!c.arrival||c.arrival===arrival));
 const percent=reservation?100:Math.max(0,Math.min(300,Math.floor(sitePercent*(100+window.reduce((n,w)=>n+w.percent-100,0)+campaign.reduce((n,c)=>n+c.boost_percent,0)+Math.floor((a.reputation-50)*(config.reputation_weight??0)/50))/100)));
 const total=(a.credit[arrival]??0)+percent,groups=reservation?1:Math.floor(total/100);
 if(!reservation)a.credit[arrival]=total%100;
 const p=analyticsPeriod(a,config,tick);a.planned+=size;a.demand+=groups*size;p.planned+=size;p.demand+=groups*size;return groups;
}
const num=(v:unknown,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=max;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function readAnalytics(v:unknown,arrivals?:string[],offers?:string[],campaigns?:string[]):v is ManagementAnalytics{
 if(!obj(v)||!Array.isArray(v['pending'])||v['pending'].length>64||!v['pending'].every(p=>obj(p)&&typeof p['arrival']==='string'&&(!arrivals||arrivals.includes(p['arrival']))&&num(p['tick'],6000)&&num(p['groups'],10000)&&Number(p['groups'])>0)||!num(v['planned'],1e9)||!num(v['demand'],1e9)||!num(v['reputation'],100))return false;
 function map(value:unknown,keys:string[]|undefined,max:number,check:(row:unknown)=>boolean){return obj(value)&&Object.keys(value).length<=max&&Object.entries(value).every(([k,r])=>(!keys||keys.includes(k))&&check(r));}
 if(!map(v['credit'],arrivals,24,n=>num(n,99))||!map(v['active'],campaigns,12,n=>num(n,12000))||!map(v['offers'],offers,24,r=>obj(r)&&['intent','budget','queue','served','revenue'].every(k=>num(r[k],1e9))))return false;
 const p=v['periods'];return Array.isArray(p)&&p.length<=24&&p.every((r,i)=>obj(r)&&num(r['start'],6000)&&(!i||Number(r['start'])>Number(p[i-1].start))&&['planned','demand','admitted','denied','served','revenue','expense','refund'].every(k=>num(r[k],1e9)));
}
