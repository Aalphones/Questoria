import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { pulseHaptic } from '../../../services/haptics';
import { InputModeService } from '../../../services/input-mode.service';
import { GameSound } from '../../../services/game-sound.service';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { FormationDrag, formationDrop, type FormationTarget } from './formation-drag';
import { BoardNavigation } from '../assembly/board-navigation';
import { ActionOwnership } from '../scene-media/action-input';
import { Ability, abilityDescription, actor, autoBattleMove, basicAbility, battleBinding, battleTeam, Battle, CombatAction, CombatImpact, Gear, Hero, heroStats, legalMoves, Move, play, prepare, previewMove, Purchase, readSession, readySpecial, replay, Session, SquadConfig, targets, Unit } from './squad.rules';

interface Flight { key:string; x:number;y:number;length:number;angle:number;kind:string; }

@Component({
  imports:[SolvedTransition],
 selector:'qst-squad-battle', changeDetection:ChangeDetectionStrategy.OnPush,
 templateUrl:'./squad.html',styleUrls:['./squad.scss','./squad-arena.scss','./squad-prep.scss','./squad-controls.scss','./formation-drag.scss'], host:{class:'episode-stage-fill'},
})
export class SquadBattle {
 readonly config=input.required<SquadConfig>(); readonly context=input.required<EventContext>();
 private readonly pause=inject(StagePause);
 private readonly host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
 protected readonly flights=signal<Flight[]>([]);
 protected readonly landed=signal(false);
 protected readonly reduced=signal(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 private readonly sound=inject(GameSound);
 private readonly inputMode=inject(InputModeService);
 private readonly document=inject(DOCUMENT);
 private readonly content=inject(ContentService); private readonly run=inject(EpisodeRun);
 private readonly finish=this.run.bindFinish(()=>this.context().output);
 private readonly stored=signal('');
 protected readonly session=computed(()=>readSession(this.stored()));
 protected readonly selectedHeroId=signal<string|null>(null);
 protected readonly pickedHeroId=signal<string|null>(null);
 protected readonly selectedAbility=signal<string|null>(null);
 protected readonly message=signal('');
 protected readonly recentUpgrade=signal<string|null>(null);
 private upgradeFeedbackTimer?:ReturnType<typeof setTimeout>;
 protected readonly submitting=signal(false);
 protected readonly fast=signal(false);
 protected readonly optionsOpen=signal(false);
 protected readonly preparing=signal(false);
 private readonly hidden=signal(false);
 private readonly actionOwner=new ActionOwnership();
 protected readonly motion=signal<{before:Battle;action:CombatAction}|null>(null);
 protected readonly hasTactics=computed(()=>!!this.config().tactics);
 protected readonly freeTeam=computed(()=>{const tactics=this.config().tactics;return !tactics||tactics.training===true;});
 protected readonly prep=computed(()=>{
   const c=this.config(), world=this.run.rosterProgress(), s=this.session();
   const prior=world?.heroRosters?.[c.roster_id];
   if(!s||s.revision!==(prior?.revision??0))return null;
   return prepare(c,prior,world?.resources??{},world?.items??{},s.purchases,s.team);
 });
 protected readonly battle=computed(()=>{
  const p=this.prep(),s=this.session();
  return p&&s?.started?replay(this.config(),p.roster,s.moves,s.team):null;
 });
 protected readonly displayBattle=computed(()=>this.motion()?.before??this.battle());
 protected readonly displayUnits=computed(()=>{
   const motion=this.motion(),b=this.displayBattle();
   return (b?.units??[]).map(u=>{
    const impact=this.landed()?motion?.action.impacts.find(i=>i.key===u.key):undefined;
    return impact?{...u,hp:Math.max(0,u.hp+impact.health),shield:Math.max(0,u.shield+impact.shield)}:u;
   });
 });
 protected readonly current=computed(()=>{const b=this.battle();return b?actor(b):undefined;});
 protected readonly activeTeam=computed(()=>{const p=this.prep(),s=this.session();return p&&s?battleTeam(this.config(),p.roster,s.team)??[]:[];});
 protected readonly selectedHero=computed(()=>this.config().heroes.find(h=>h.id===this.selectedHeroId())??this.rosterHeroes()[0]??this.config().heroes[0]);
 protected readonly keyboard=computed(()=>this.inputMode.mode()==='keyboard');
 protected readonly teamSlots=computed(()=>Array.from({length:this.config().team_size},(_,i)=>this.rosterHeroes()[i]??null));
 protected readonly drag=new FormationDrag(this.host,{
  canStart:id=>this.preparing()&&this.freeTeam()&&!this.pause.isOpen()&&!!this.prep()?.roster.levels[id],
  canDrop:(id,target)=>this.teamDrop(id,target)!==null,
  drop:(id,target)=>this.dropHero(id,target),
 });
 protected readonly dragHero=computed(()=>this.config().heroes.find(h=>h.id===this.drag.ghost()?.id));
 protected readonly allies=computed(()=>this.displayUnits().filter(u=>u.side==='hero'));
 protected readonly enemies=computed(()=>this.displayUnits().filter(u=>u.side==='enemy'));
 protected readonly legal=computed(()=>{const b=this.battle();return b&&this.session()&&this.prep()?legalMoves(this.config(),b):[];});
 protected readonly manualTurn=computed(()=>{
   const b=this.battle(),u=this.current();
   return !!b&&b.status==='playing'&&!!u&&u.side==='hero'&&this.hasTactics()&&!this.session()?.auto;
 });
 protected readonly turnAbilities=computed(()=>{
   const u=this.current();if(!u||!this.manualTurn())return [];
   const ids=[...new Set(this.legal().map(m=>m.ability))];
   return u.hero.abilities.filter(a=>ids.includes(a.id));
 });
 protected readonly selectedTargets=computed(()=>{
   const ability=this.selectedAbility();return ability?this.legal().filter(m=>m.ability===ability).map(m=>m.target):[];
 });
 protected readonly previews=computed(()=>{
   const ability=this.selectedAbility(),b=this.battle(),u=this.current();
   const out:Record<string,string>={};
   if(!ability||!b||!u)return out;
   const rule=u.hero.abilities.find(a=>a.id===ability);
   for(const m of this.legal().filter(v=>v.ability===ability)){
     const p=previewMove(this.config(),b,m);if(!p)continue;
     const parts:string[]=[];
     if(p.damage)parts.push('−'+p.damage+' LP');
     if(p.blocked)parts.push(p.blocked+' Schild');
     if(p.healed)parts.push('+'+p.healed+' LP');
     if(p.shield)parts.push('+'+p.shield+' Schild');
     if(rule&&['poison','weakness','expose','taunt','regenerate'].includes(rule.effect))parts.push(p.duration+' Züge');
     if(rule?.effect==='cleanse')parts.push('reinigt');
     out[m.target]=parts.join(' · ')||'—';
   }
   return out;
 });
 constructor(){
  this.run.trackInteraction({ squadSession:this.stored });
  this.actionOwner.claim('battle');
  effect(()=>{if(this.pause.isOpen())this.actionOwner.pause();else this.actionOwner.resume();});
  effect(()=>{if(this.motion())this.actionOwner.lock();else this.actionOwner.unlock();});
  inject(DestroyRef).onDestroy(()=>this.actionOwner.release('battle'));
  const detach=new BoardNavigation(this.host,true,()=>this.pause.isOpen()).attach();
  inject(DestroyRef).onDestroy(detach);
  inject(DestroyRef).onDestroy(this.drag.attach());
  effect(()=>{if(this.pause.isOpen()||!this.preparing()){this.drag.cancel();this.pickedHeroId.set(null);}});
  effect(()=>{if(!this.manualTurn())this.selectedAbility.set(null);});
  effect(()=>{const c=this.config();untracked(()=>{
   const world=this.run.rosterProgress(), prior=world?.heroRosters?.[c.roster_id];
   if(!this.prep()||this.session()?.started&&!this.battle()){
    const prep=prepare(c,prior,world?.resources??{},world?.items??{},[]);
    if(prep)this.save({purchases:[],team:prep.roster.team,moves:[],started:false,auto:false,revision:prior?.revision??0,binding:battleBinding(c)});
    else this.message.set(this.session()?'Kaderstand geändert – letzter bestätigter Stand wurde geladen.':'Teamkonfiguration nicht kompatibel.');
   }
  });});
  effect(onCleanup=>{
   const b=this.battle(),s=this.session(),u=this.current();
   if(this.pause.isOpen()||this.optionsOpen()||this.hidden()||this.preparing()||this.motion()||b?.status!=='playing'||!s||!u)return;
   if(this.hasTactics()&&u.side==='hero'&&!s.auto)return;
   const timer=setTimeout(()=>{if(!this.pause.isOpen()&&!this.optionsOpen()&&!this.document.hidden&&this.battle()===b){const latest=this.session();const m=autoBattleMove(b,!!latest?.auto,latest?.queued??[],this.config());if(m)this.move(m);}},this.fast()?80:210);
   onCleanup(()=>clearTimeout(timer));
  });
  effect(onCleanup=>{
   if(!this.motion()||this.pause.isOpen()||this.optionsOpen()||this.hidden())return;
   const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
   const frame=this.motion()!;const hit=setTimeout(()=>{if(!this.landed()){this.landed.set(true);this.sound.play(frame.action.effect==='heal'||frame.action.effect==='shield'?'collect':'tap');}},untracked(this.landed)?0:reduced?0:this.fast()?140:340);
   const timer=setTimeout(()=>{this.motion.set(null);this.flights.set([]);this.landed.set(false);},reduced?100:this.fast()?380:780);
   onCleanup(()=>{clearTimeout(timer);clearTimeout(hit);});
  });
  // When returning to a hidden/restored document the next deterministic move resumes, not a second move.
  const wake=()=>this.hidden.set(this.document.hidden);wake();
  const blur=()=>{this.hidden.set(true);this.drag.cancel();this.pickedHeroId.set(null);this.selectedAbility.set(null);};
  this.document.addEventListener('visibilitychange',wake);
  const win=this.document.defaultView;
  win?.addEventListener('blur',blur);win?.addEventListener('focus',wake);
  const keyboard=(event:KeyboardEvent)=>{
    if(event.defaultPrevented||event.repeat||event.ctrlKey||event.metaKey||event.altKey||this.pause.isOpen()||this.hidden()||
      (this.document.activeElement!==this.document.body&&!this.host.contains(this.document.activeElement)))return;
    if(event.key==='Escape'){
      if(this.optionsOpen()){this.setOptions(false);event.preventDefault();event.stopPropagation();}
      else if(this.selectedAbility()){this.selectedAbility.set(null);event.preventDefault();event.stopPropagation();}
      else if(this.pickedHeroId()){this.pickedHeroId.set(null);event.preventDefault();event.stopPropagation();}
    }else if(!this.preparing()&&!this.optionsOpen()&&/^[1-6]$/.test(event.key)){
      if(this.hasTactics()){
        const ability=this.turnAbilities()[Number(event.key)-1];
        if(ability){this.tapAbility(ability);event.preventDefault();}
      }else{
        const hero=this.allies()[Number(event.key)-1];if(hero){this.special(hero);event.preventDefault();}
      }
    }
  };
  this.host.addEventListener('keydown',keyboard);
  inject(DestroyRef).onDestroy(()=>{
    this.document.removeEventListener('visibilitychange',wake);win?.removeEventListener('blur',blur);win?.removeEventListener('focus',wake);
    this.host.removeEventListener('keydown',keyboard);
    clearTimeout(this.upgradeFeedbackTimer);
  });
 }
 private save(s:Session){this.stored.set(JSON.stringify(s));}
 protected picture(hero:Hero){return hero.sprite?this.content.assetUrl(this.context(),hero.sprite):null;}
 protected pick(h:Hero){const s=this.session();if(this.actionOwner.state.locked||!s||!this.freeTeam()||!this.prep()?.roster.levels[h.id]||!this.preparing()||this.pause.isOpen())return;
  const team=s.team.includes(h.id)?s.team.filter(id=>id!==h.id):[...s.team.slice(0,this.config().team_size-1),h.id];
  if(team.length&&team.length<=this.config().team_size){this.save({...s,team});this.pickedHeroId.set(null);}
 }
 protected purchase(h:Hero,kind:'recruit'|'train'|'rank'){this.applyPurchase({hero:h.id,kind});}
 protected equip(h:Hero,g:Gear){this.applyPurchase({hero:h.id,kind:'equip',slot:g.slot,item:g.item_id});}
 protected unequip(h:Hero,slot:string){this.applyPurchase({hero:h.id,kind:'unequip',slot});}
 private applyPurchase(p:Purchase){const s=this.session(),world=this.run.rosterProgress(),c=this.config();if(!s||!this.preparing())return;
  const purchases=[...s.purchases,p];
  if(prepare(c,world?.heroRosters?.[c.roster_id],world?.resources??{},world?.items??{},purchases,s.team)){
    this.save({...s,purchases});
    this.recentUpgrade.set(p.hero);clearTimeout(this.upgradeFeedbackTimer);
    this.upgradeFeedbackTimer=setTimeout(()=>this.recentUpgrade.set(null),520);
    this.sound.play('collect');pulseHaptic(18,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
  }
  else this.message.set('Die Voraussetzungen oder Materialien fehlen.');
 }
 protected begin(){const s=this.session();if(s&&this.prep()&&this.activeTeam().length){this.message.set('');this.selectedAbility.set(null);this.preparing.set(false);this.save({...s,started:true,moves:[],queued:[]});}}
 protected retry(){const s=this.session();if(s){this.motion.set(null);this.selectedAbility.set(null);this.preparing.set(false);this.save({...s,started:true,moves:[],queued:[],auto:false});}}
 protected prepareTeam(){this.preparing.set(true);this.pickedHeroId.set(null);this.selectedAbility.set(null);this.selectedHeroId.set(this.rosterHeroes()[0]?.id??null);}
 protected selectHero(id:string){
   if(this.pause.isOpen()||!this.preparing())return;
   this.selectedHeroId.set(id);
   this.pickedHeroId.set(this.freeTeam()&&this.prep()?.roster.levels[id]&&this.pickedHeroId()!==id?id:null);
 }
 protected validSlot(index:number){const id=this.pickedHeroId();return !!id&&this.teamDrop(id,index)!==null;}
 protected tapSlot(index:number){
   const id=this.pickedHeroId(),h=this.teamSlots()[index];
   if(id&&this.validSlot(index)){this.dropHero(id,index);return;}
   if(h)this.selectHero(h.id);else this.pickedHeroId.set(null);
 }
 private teamDrop(id:string,target:FormationTarget):string[]|null{
  const p=this.prep();return p&&this.preparing()&&this.freeTeam()&&!this.pause.isOpen()?formationDrop(p.roster.team,this.config().team_size,p.roster.levels,id,target):null;
 }
 private dropHero(id:string,target:FormationTarget):void{
  const s=this.session(),team=this.teamDrop(id,target);if(!s||!team)return;
  this.save({...s,team});this.pickedHeroId.set(null);this.selectedHeroId.set(id);pulseHaptic(18,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
 }
 protected closePreparation(){const s=this.session();if(!s)return;this.preparing.set(false);this.motion.set(null);this.flights.set([]);this.landed.set(false);this.save({...s,started:false,moves:[],queued:[]});}
 protected rosterHeroes(){return this.activeTeam().flatMap(id=>this.config().heroes.filter(h=>h.id===id));}
 protected hasSpecial(u:Unit){return u.hero.abilities.some(a=>a.id!==basicAbility(u).id);}
 protected specialReady(u:Unit){const b=this.battle(),valid=b?.units.find(v=>v.key===u.key);return !!b&&!!valid&&valid.hp>0&&readySpecial(b,valid);}
 protected queued(u:Unit){return this.session()?.queued?.includes(u.key)??false;}
 protected special(u:Unit){const s=this.session();if(this.actionOwner.state.locked||this.hasTactics()||this.pause.isOpen()||this.optionsOpen()||this.hidden()||!s||s.auto||!this.specialReady(u)||u.side!=='hero'||!s.team.includes(u.hero.id))return;const q=s.queued??[];pulseHaptic(18,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);this.save({...s,queued:q.includes(u.key)?q.filter(k=>k!==u.key):[...q,u.key]});}
 protected toggleAuto(){const s=this.session();if(s&&!this.pause.isOpen()&&!this.hidden()){this.selectedAbility.set(null);this.save({...s,auto:!s.auto,queued:[]});}}
 protected setOptions(open:boolean){
   if(this.pause.isOpen())return;
   this.optionsOpen.set(open);
   this.document.defaultView?.requestAnimationFrame(()=>{
     if(this.optionsOpen()===open&&!this.pause.isOpen())this.host.querySelector<HTMLElement>(open?'.squad-options-panel button':'.squad-gear')?.focus();
   });
 }
 protected description(a:Ability){return abilityDescription(a);}
 protected itemName(id?:string,group='items'){const c=this.context();return id?(this.content.rulesFor(c.world_id,c.release_id)?.labels?.[group]?.[id]?.name??(group==='items'?'Fragment':'Rohstoff')):'';}
 protected specialSprite(u:Unit):string|null{
   const abilities=u.hero.abilities.filter(a=>a.id!==basicAbility(u).id);
   // Multiple abilities are chosen by the existing tactical targeting logic,
   // so never promise a particular skill image before the actual move.
   const id=(abilities.length===1?abilities[0].sprite_asset_id:undefined)??this.config().control_art?.action??u.hero.sprite;
   return id?this.content.assetUrl(this.context(),id):null;
 }
 protected skillBezel():string|null{
   const id=this.config().control_art?.bezel;
   return id?'url("'+this.content.assetUrl(this.context(),id)+'")':null;
 }
 protected specialLabel(u:Unit){const charge=Math.min(100,u.charge??0);return u.hero.name+' – Spezialfähigkeit '+(this.queued(u)?'vorgemerkt':this.specialReady(u)?'bereit':charge+' Prozent');}
 protected specialTitle(action:CombatAction){const u=this.motion()?.before.units.find(v=>v.key===action.actor);return !!u&&action.ability!==basicAbility(u).id;}
 protected role(h:Hero){return ({tank:'Schutz',attacker:'Angriff',healer:'Heilung',support:'Unterstützung',controller:'Störung'})[h.role];}
 protected effectLabel(a:Ability){return ({damage:'Schaden',heal:'Heilung',shield:'Schild',poison:'Gift',weakness:'Schwäche',cleanse:'Reinigen',drain:'Energie stehlen',taunt:'Schutzruf',expose:'Entblößen',regenerate:'Regeneration'})[a.effect];}
 protected actionLabel(a:CombatAction){return ({damage:'Angriff',heal:'Heilung',shield:'Schild',poison:'Gift',weakness:'Schwäche',cleanse:'Reinigung',drain:'Energie entzogen',taunt:'Schutzruf',expose:'Entblößt',regenerate:'Regeneration'})[a.effect];}
 protected stagePaused(){return this.pause.isOpen();}
 protected pauseOpen(){return this.pause.isOpen()||this.optionsOpen()||this.hidden();}
 protected heroName(id:string){return this.config().heroes.find(h=>h.id===id)?.name??id;}
 protected background(){const id=this.config().background;return id?'url("'+this.content.assetUrl(this.context(),id)+'")':null;}
 protected actionSource(u:Unit){return this.motion()?.action.actor===u.key;}
 protected impact(u:Unit):CombatImpact|undefined{return this.landed()?this.motion()?.action.impacts.find(v=>v.key===u.key):undefined;}
 protected toggleFast(){this.fast.update(v=>!v);}
 protected tapAbility(a:Ability){
  if(this.actionOwner.state.locked||this.motion()||this.pause.isOpen()||this.optionsOpen()||this.hidden()||!this.manualTurn())return;
  const moves=this.legal().filter(m=>m.ability===a.id);
  const first=moves[0];if(!first)return;
  if(this.selectedAbility()===a.id){this.selectedAbility.set(null);return;}
  if(a.target==='self'||a.target.startsWith('all_')||moves.length===1){this.move({ability:a.id,target:first.target});return;}
  this.selectedAbility.set(a.id);
  pulseHaptic(12,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
 }
 protected targetable(u:Unit):boolean{return this.manualTurn()&&!!this.selectedAbility()&&this.selectedTargets().includes(u.key);}
 protected selectedTarget(u:Unit):boolean{return this.selectedAbility()!==null&&this.targetable(u);}
 protected selectedAbilityLabel():string{const id=this.selectedAbility();const a=this.current()?.hero.abilities.find(v=>v.id===id);return a?'Ziel für '+a.label+' wählen':'Fähigkeit wählen';}
 protected preview(u:Unit):string{return this.previews()[u.key]??'';}
 protected tapUnit(u:Unit){
  const ability=this.selectedAbility();
  if(this.actionOwner.state.locked||!ability||this.motion()||this.pause.isOpen()||this.optionsOpen()||this.hidden()||!this.manualTurn())return;
  if(!this.selectedTargets().includes(u.key))return;
  this.move({ability,target:u.key});
 }
 protected cancelSelection(){this.selectedAbility.set(null);}
 private move(m:Move){const b=this.battle(),s=this.session();if(this.pause.isOpen()||this.optionsOpen()||this.motion()||!b||!s)return;
  const next=play(this.config(),b,m);if(!next)return;
  this.selectedAbility.set(null);
  if(next.action){this.landed.set(false);this.flights.set(this.makeFlights(b,next.action,m));this.motion.set({before:b,action:next.action});}
  this.save({...s,moves:[...s.moves,m],queued:(s.queued??[]).filter(k=>k!==next.action?.actor)});
 }
 private makeFlights(b:Battle,action:CombatAction,m:Move):Flight[]{
  const field=this.host.querySelector<HTMLElement>('.field');if(!field)return [];
  const rect=field.getBoundingClientRect();
  const centre=(key:string)=>{const u=field.querySelector<HTMLElement>('[data-unit="'+key+'"] .combat-avatar');const r=u?.getBoundingClientRect();return r?{x:r.x+r.width/2-rect.x,y:r.y+r.height*.46-rect.y}:null;};
  const source=centre(action.actor);if(!source)return [];
  const u=b.units.find(v=>v.key===action.actor)!;
  const ability=u.hero.abilities.find(a=>a.id===m.ability)!;
  const keys=ability.target.startsWith('all_')?targets(b,u,ability).map(v=>v.key):[m.target];
  const kind=action.effect==='damage'?(m.ability===basicAbility(u).id?'bolt':'beam'):action.effect==='drain'?'beam': ['heal','regenerate','cleanse'].includes(action.effect)?'heal':['shield','taunt'].includes(action.effect)?'ward':'hex';
  return keys.flatMap(key=>{const dest=centre(key);if(!dest)return [];const dx=dest.x-source.x,dy=dest.y-source.y;return [{key,x:source.x,y:source.y,length:Math.hypot(dx,dy),angle:Math.atan2(dy,dx)*180/Math.PI,kind}];});
 }
 protected complete(){const s=this.session(),b=this.battle(),p=this.prep();if(!s||!p||b?.status!=='won'||this.motion()||this.submitting())return;
  this.submitting.set(true);
  const alive=b.units.filter(u=>u.side==='hero'&&u.hp>0);
  this.finish({kind:'story',details:{victory:true,survivors:alive.length,rounds:b.round,team_power:Math.min(200,alive.reduce((sum,u)=>sum+p.roster.levels[u.hero.id],0))},heroRoster:{expectedRevision:s.revision,team:s.team,purchases:s.purchases,session:this.stored()}});
 }
 protected cost(h:Hero){const p=this.prep();return p?.roster.levels[h.id]?p.resources[h.train_resource_id??'']??0:p?.items[h.fragment_item_id??'']??0;}
 protected rank(h:Hero){return this.prep()?.roster.ranks?.[h.id]??1;}
 protected rankFunds(h:Hero){const p=this.prep();return h.rank_item_id?p?.items[h.rank_item_id]??0:p?.resources[h.rank_resource_id??'']??0;}
 protected gearFunds(g:Gear){return this.prep()?.items[g.item_id]??0;}
 protected equipped(h:Hero){return Object.entries(this.prep()?.roster.equipment?.[h.id]??{});}
 protected stats(h:Hero){const r=this.prep()?.roster;return heroStats(h,r?.levels[h.id]??1,r?.ranks?.[h.id]??1,r?.equipment?.[h.id]);}
 protected unitName(b:Battle,key:string){return b.units.find(u=>u.key===key)?.hero.name??key;}
}
