import {canSee} from '../../../../services/strategy-core/development';
import {ChangeDetectionStrategy,Component,computed,inject,input,signal} from '@angular/core';
import {ContentService} from '../../../../services/content.service';
import type {StrategyConfig,StrategyState} from '../../../../services/strategy-core/simulation';
import type {ManagementConfig,ManagementState,Visitor} from '../../../../services/strategy-core/management';
import type {EventContext} from '../../../../models/event-runtime.types';
@Component({
  selector:'qst-management-map',templateUrl:'./management-map.html',styleUrl:'./management-map.scss',changeDetection:ChangeDetectionStrategy.OnPush,
})
export class ManagementMap{
  readonly config=input.required<StrategyConfig&{management?:ManagementConfig}>();
  readonly state=input.required<StrategyState&{management?:ManagementState}>();
  readonly context=input.required<EventContext>();
  private readonly assets=inject(ContentService);
  protected readonly selected=signal<number|null>(null);
  protected readonly model=computed(()=>this.state().management);
  protected readonly data=computed(()=>this.config().management);
  protected readonly detail=computed(()=>this.model()?.visitors.find(v=>v.id===this.selected()));
  protected readonly markers=computed(()=>{
    const groups=new Map<string,Visitor[]>(),detail=this.data()?.analytics?.detail??'grouped';
    for(const v of this.model()?.visitors??[]){if(v.phase==='serving'||!canSee(this.config(),this.state(),'player',v))continue;const protectedGuest=!!v.reservation||v.tickets.length>0;
      const key=v.x+':'+v.y+(detail==='individual'||protectedGuest?':'+v.id:'');groups.set(key,[...(groups.get(key)??[]),v]);}
    const occupied=new Map<string,number>();
    return [...groups].map(([key,visitors])=>{const first=visitors[0],cell=first.x+':'+first.y,index=occupied.get(cell)??0;occupied.set(cell,index+1);return {key,visitors,first,count:visitors.reduce((n,v)=>n+v.size,0),waiting:visitors.some(v=>v.phase==='queue'),offsetX:(index%3-1)*.14,offsetY:(Math.floor(index/3)%3-1)*.10};});
  });
  protected sprite(v:Visitor):string|null{const name=this.data()?.profiles.find(p=>p.id===v.profile)?.sprite_asset_id;return name?this.assets.assetUrl(this.context(),name):null;}
  protected label(v:Visitor):string{return this.data()?.profiles.find(p=>p.id===v.profile)?.label??v.profile;}
  protected target(v:Visitor):string{return this.data()?.offers.find(o=>o.id===v.target)?.label??'Ausgang';}
  protected needs(v:Visitor){const p=this.data()?.profiles.find(p=>p.id===v.profile);return (p?.needs??[]).map((n,i)=>({label:n.id,value:v.needs[i],max:n.max}));}
  protected waiting(offer:string):number{return (this.model()?.visitors??[]).filter(v=>v.target===offer&&v.phase==='queue').reduce((n,v)=>n+v.size,0);}
  protected occupied(offer:string):number{return (this.model()?.jobs??[]).filter(j=>j.offer===offer).reduce((n,j)=>n+j.places,0);}
  protected reason(v:Visitor):string{return ({needs:'Bedürfnis',reservation:'Reservierung',ticket:'Ticket',preference:'Vorliebe',reachable:'Erreichbar',wait:'Wartet zu lange',closed:'Geschlossen',blocked:'Weg blockiert',budget:'Zu teuer',service:'In Bedienung',served:'Bedient',crowd:'Gedränge',no_offer:'Kein Angebot',alternative:'Alternative gesucht',waiting:'Wartet auf Angebot',arrival:'Ankunft',refund:'Storniert',done:'Fertig'} as Record<string,string>)[v.reason]??v.reason;}
}
