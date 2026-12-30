import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { EpisodeRun } from '../../episode/episode-run';
import { Ability, actor, autoMove, available, Battle, Hero, Move, play, prepare, Purchase, readSession, replay, Session, SquadConfig, targets, Unit } from './squad.rules';

@Component({
 selector:'qst-squad-battle', changeDetection:ChangeDetectionStrategy.OnPush,
 templateUrl:'./squad.html',styleUrl:'./squad.scss', host:{class:'episode-stage-fill'},
})
export class SquadBattle {
 readonly config=input.required<SquadConfig>(); readonly context=input.required<EventContext>();
 private readonly content=inject(ContentService); private readonly run=inject(EpisodeRun);
 private readonly finish=this.run.bindFinish(()=>this.context().output);
 private readonly stored=signal('');
 protected readonly session=computed(()=>readSession(this.stored()));
 protected readonly selection=signal<string|null>(null);
 protected readonly message=signal('');
 protected readonly submitting=signal(false);
 protected readonly prep=computed(()=>{
   const c=this.config(), world=this.run.rosterProgress(), s=this.session();
   const prior=world?.heroRosters?.[c.roster_id];
   if(!s||s.revision!==(prior?.revision??0))return null;
   return prepare(c,prior,world?.resources??{},world?.items??{},s.purchases,s.team);
 });
 protected readonly battle=computed(()=>{
  const p=this.prep(),s=this.session();
  return p&&s?.started?replay(this.config(),p.roster,s.moves):null;
 });
 protected readonly current=computed(()=>{const b=this.battle();return b?actor(b):undefined;});
 protected readonly abilities=computed(()=>{const b=this.battle(),u=this.current();return b&&u?u.hero.abilities.map(a=>({a,ready:available(b,u,a)})):[];});
 protected readonly allies=computed(()=>this.battle()?.units.filter(u=>u.side==='hero')??[]);
 protected readonly enemies=computed(()=>this.battle()?.units.filter(u=>u.side==='enemy')??[]);
 constructor(){
  this.run.trackInteraction({ squadSession:this.stored });
  effect(()=>{const c=this.config();untracked(()=>{
   const world=this.run.rosterProgress(), prior=world?.heroRosters?.[c.roster_id];
   if(!this.prep()||this.session()?.started&&!this.battle()){
    const prep=prepare(c,prior,world?.resources??{},world?.items??{},[]);
    if(prep)this.save({purchases:[],team:prep.roster.team,moves:[],started:false,auto:false,revision:prior?.revision??0});
    else this.message.set('Teamkonfiguration nicht kompatibel.');
   }
  });});
  effect(onCleanup=>{
   const b=this.battle(),s=this.session(),u=this.current();
   if(b?.status!=='playing'||!s||!u||(!s.auto&&u.side==='hero'))return;
   const timer=setTimeout(()=>{if(this.battle()===b){const m=autoMove(b);if(m)this.move(m);}},420);
   onCleanup(()=>clearTimeout(timer)); 
  });
 }
 private save(s:Session){this.stored.set(JSON.stringify(s));}
 protected picture(hero:Hero){return hero.sprite?this.content.assetUrl(this.context(),hero.sprite):null;}
 protected pick(h:Hero){const s=this.session();if(!s||!this.prep()?.roster.levels[h.id]||s.started)return;
  const team=s.team.includes(h.id)?s.team.filter(id=>id!==h.id):[...s.team.slice(0,this.config().team_size-1),h.id];
  if(team.length&&team.length<=this.config().team_size)this.save({...s,team});
 }
 protected rotate(id:string){const s=this.session();if(!s||s.started)return;this.save({...s,team:[id,...s.team.filter(x=>x!==id)]});}
 protected purchase(h:Hero,kind:Purchase['kind']){const s=this.session(),world=this.run.rosterProgress(),c=this.config();if(!s||s.started)return;
  const purchases=[...s.purchases,{hero:h.id,kind}];
  if(prepare(c,world?.heroRosters?.[c.roster_id],world?.resources??{},world?.items??{},purchases,s.team))this.save({...s,purchases});
  else this.message.set('Die Voraussetzungen oder Materialien fehlen.');
 }
 protected begin(){const s=this.session();if(s&&this.prep()){this.selection.set(null);this.message.set('');this.save({...s,started:true,moves:[]});}}
 protected retry(){const s=this.session();if(s){this.selection.set(null);this.save({...s,started:false,moves:[],auto:false});}}
 protected toggleAuto(){const s=this.session();if(s)this.save({...s,auto:!s.auto});}
 protected role(h:Hero){return ({tank:'Schutz',attacker:'Angriff',healer:'Heilung',support:'Unterstützung',controller:'Störung'})[h.role];}
 protected effectLabel(a:Ability){return ({damage:'Schaden',heal:'Heilung',shield:'Schild',poison:'Gift',weakness:'Schwäche'})[a.effect];}
 protected choose(a:Ability){this.selection.set(a.id);}
 protected canTarget(v:Unit){const b=this.battle(),u=this.current(),a=u?.hero.abilities.find(a=>a.id===this.selection());return !!(b&&u&&u.side==='hero'&&a&&available(b,u,a)&&targets(b,u,a).some(t=>t.key===v.key));}
 protected chooseTarget(v:Unit){if(this.canTarget(v)&&this.selection())this.move({ability:this.selection()!,target:v.key});}
 private move(m:Move){const b=this.battle(),s=this.session();if(!b||!s||!play(this.config(),b,m))return;
  this.selection.set(null);this.save({...s,moves:[...s.moves,m]});
 }
 protected complete(){const s=this.session(),b=this.battle(),p=this.prep();if(!s||!p||b?.status!=='won'||this.submitting())return;
  this.submitting.set(true);
  const alive=b.units.filter(u=>u.side==='hero'&&u.hp>0);
  this.finish({kind:'story',details:{victory:true,survivors:alive.length,rounds:b.round,team_power:alive.reduce((sum,u)=>sum+p.roster.levels[u.hero.id],0)},heroRoster:{expectedRevision:s.revision,team:s.team,purchases:s.purchases,session:this.stored()}});
 }
 protected cost(h:Hero){const p=this.prep();return p?.roster.levels[h.id]?p.resources[h.train_resource_id??'']??0:p?.items[h.fragment_item_id??'']??0;}
 protected unitName(b:Battle,key:string){return b.units.find(u=>u.key===key)?.hero.name??key;}
}
