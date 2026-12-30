import {cohortGuests} from '../../../../services/strategy-core/management-cohorts';
import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy,Component,computed,inject,input,output,signal} from '@angular/core';
import type {StrategyConfig,StrategyState} from '../../../../services/strategy-core/simulation';
import {managementWaits,managementMetric,type ManagementConfig,type ManagementState,type ManagementOffer,type ManagementOrder,type ManagementAdapter,type ManagementMetric} from '../../../../services/strategy-core/management';
import type {EventContext} from '../../../../models/event-runtime.types';
import {ContentService} from '../../../../services/content.service';

@Component({selector:'qst-management-panel',imports:[DecimalPipe],templateUrl:'./management-panel.html',styleUrl:'./management-panel.scss',changeDetection:ChangeDetectionStrategy.OnPush})
export class ManagementPanel{
  readonly config=input.required<StrategyConfig&{management?:ManagementConfig}>();
  readonly state=input.required<StrategyState&{management?:ManagementState}>();
  readonly context=input.required<EventContext>();
  readonly paused=input(false);
  readonly adapter=input<ManagementAdapter>();
  readonly order=output<ManagementOrder>();
  private readonly content=inject(ContentService);
  protected readonly section=signal<'offers'|'finance'|'tickets'|'demand'|'market'>('offers');
  protected readonly selected=signal<string|null>(null);
  protected readonly data=computed(()=>this.config().management!);
  protected readonly model=computed(()=>this.state().management!);
  protected readonly waits=computed(()=>managementWaits(this.config(),this.state(),this.adapter()));
  protected readonly offer=computed(()=>this.data().offers.find(o=>o.id===this.selected())??this.data().offers[0]);
  protected readonly jobs=computed(()=>this.model().jobs.filter(j=>j.offer===this.offer()?.id));
  protected readonly pendingCount=computed(()=>this.model().analytics?.pending.reduce((n,p)=>n+p.groups,0)??0);
  protected readonly marketShare=computed(()=>{const m=this.model().market;return m&&m.player+m.external?Math.round(m.player/(m.player+m.external)*100):0;});
  protected readonly cohortCount=computed(()=>cohortGuests(this.model()));
  protected readonly guestCount=computed(()=>this.model().visitors.reduce((n,v)=>n+v.size,0)+this.cohortCount());
  protected readonly metric=computed(()=>{const goal=this.config().goal as {metric?:ManagementMetric};return managementMetric(this.state(),goal.metric??'served');});
  protected url(name:string|undefined):string|null{return name?this.content.assetUrl(this.context(),name):null;}
  protected stationImage(o:ManagementOffer):string|null{
    return this.url(o.sprite_asset_id??this.config().buildings.find(b=>b.id===this.config().starting_buildings.find(s=>s.id===o.site)?.type)?.sprite_asset_id);
  }
  protected offerLabel(id:string):string{return this.data().offers.find(o=>o.id===id)?.label??id;}
  protected waitTime(id:string):string{const n=this.wait(id).forecast;return n===null?'–':Math.ceil(n/20)+'s';}
  protected wait(id:string):{waiting:number;forecast:number|null}{return this.waits().find(w=>w.offer===id)??{waiting:0,forecast:null};}
  protected counters(o:ManagementOffer){return Array.from({length:o.servers},(_,counter)=>({counter,waiting:this.model().visitors.filter(v=>v.target===o.id&&v.counter===counter&&(v.phase==='queue'||v.phase==='walk')).reduce((n,v)=>n+v.size,0),busy:this.model().jobs.some(j=>j.offer===o.id&&j.counter===counter)}));}
  protected activeCount(id:string):number{return this.model().jobs.filter(j=>j.offer===id).reduce((n,j)=>n+j.places,0);}
  protected price(o:ManagementOffer):number{return o.ticket_sale?this.data().tickets?.find(t=>t.id===o.ticket_sale)?.price??0:this.model().offers[o.id].price;}
  protected money(n:number):string{return (n/100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});}
  protected adjust(o:ManagementOffer,delta:number):void{
    if(this.paused()||o.ticket_sale||this.model().jobs.some(j=>j.offer===o.id))return;
    const live=this.model().offers[o.id];
    this.order.emit({kind:'management_offer',offer:o.id,price:Math.max(0,Math.min(100000,live.price+delta)),open:live.open});
  }
  protected toggle(o:ManagementOffer):void{if(!this.paused()){const live=this.model().offers[o.id];this.order.emit({kind:'management_offer',offer:o.id,price:live.price,open:!live.open});}}
  protected campaign(id:string):void{if(!this.paused())this.order.emit({kind:'management_campaign',campaign:id});}
  protected cancel(job:number):void{if(!this.paused())this.order.emit({kind:'management_cancel',job});}
  protected contract(id:string):void{if(!this.paused())this.order.emit({kind:'management_contract',contract:id});}
  protected blocked(reason:string|null):string{return reason==='staff'?'♟':reason==='materials'?'▣':reason==='seats'?'▤':reason==='utility'?'⚡':reason==='closed'?'🔒':'✓';}
  protected blockedLabel(reason:string|null):string{return reason==='staff'?'Personal fehlt':reason==='materials'?'Material fehlt':reason==='seats'?'Sitzplatz fehlt':reason==='utility'?'Versorgung fehlt':reason==='closed'?'Geschlossen':'Bereit';}
}
