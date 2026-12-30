import { pulseHaptic } from '../../../services/haptics';
import { InputModeService } from '../../../services/input-mode.service';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { EpisodeRun } from '../../episode/episode-run';
import { MobileBoardDrag, type DragGhost } from '../mobile-board-drag';
import { BoardNavigation } from '../assembly/board-navigation';
import { StagePause } from '../../episode/stage-pause';
import { type DuelConfig, type DuelState, type DuelFrame, type Move, type Replay, type Unit, legalMoves, restoreReplay, validDeck, rowPower, points, locationRevealed, MAX_MOVES } from './card-duel.rules';

@Component({
  selector:'qst-card-duel',
  imports:[NgTemplateOutlet],
  templateUrl:'./card-duel.html',
  styleUrls:['./card-duel.scss','./card-duel-legacy-mobile.scss','./card-duel-faithful.scss','./card-duel-profiles.scss','./card-duel-responsive.scss'],
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{class:'episode-stage-fill','[class.direct]':'direct()'},
})
export class CardDuel {
  readonly config=input.required<DuelConfig>();
  readonly context=input.required<EventContext>();
  /** Direct game owns the journal; an episode owns its usual interaction save. */
  readonly externalReplay=input<string|null>(null);
  readonly busy=input(false);
  readonly deckStarted=output<readonly string[]>();
  readonly movePlayed=output<Move>();
  readonly animationChanged=output<boolean>();
  protected readonly dragGhost=signal<DragGhost|null>(null);
  private readonly touchDrag:MobileBoardDrag<{index:number;id:string}>;
  protected readonly direct=computed(()=>this.externalReplay()!==null);
  private readonly replay=computed(()=>this.externalReplay()??this.saved());
  private readonly content=inject(ContentService);
  private readonly inputMode=inject(InputModeService);
  private readonly run=inject(EpisodeRun, {optional:true});
  private readonly pause=inject(StagePause, {optional:true});
  private readonly finish=this.run?.bindFinish(()=>this.context().output);
  private readonly saved=signal('');
  private readonly edited=signal<string[]|null>(null);
  protected readonly draft=computed(()=>this.edited()??this.config().player_deck);
  private readonly canonical=computed(()=>restoreReplay(this.config(),this.replay()));
  private readonly shown=signal<DuelState|null>(null);
  protected readonly state=computed(()=>this.shown()??this.canonical());
  protected readonly animating=signal(false);
  protected readonly announcement=signal('');
  protected readonly changed=signal<ReadonlySet<string>>(new Set());
  private priorRaw:string|undefined;
  private priorSeed:number|undefined;
  private timer:ReturnType<typeof setTimeout>|undefined;
  private queue:DuelFrame[]=[];
  protected readonly locked=computed(()=>this.busy()||this.animating()||!!this.pause?.isOpen()||(this.shown()!==null&&this.shown()!==this.canonical()));
  protected readonly profile=computed(()=>this.config().profile);
  protected readonly faithful=computed(()=>['gwent','pokemon','lorcana','snap'].includes(this.profile()));
  protected readonly purpose=computed(()=>({
    gwent:'Gewinne zwei Runden durch höhere Gesamtstärke.',
    pokemon:'Hol dir Preiskarten, indem deine aktive Kreatur die andere besiegt.',
    lorcana:'Sammle als Erste oder Erster '+(this.config().quest_goal??20)+' Sternpunkte.',
    snap:'Führe nach sechs Zügen an mehr Orten.'
  })[this.profile() as 'gwent'|'pokemon'|'lorcana'|'snap']??'');
  protected readonly instructions=computed(()=>({
    gwent:['Eine Karte wählen, dann eine Reihe antippen.','Passen spart deine restlichen Karten für die nächste Runde.','Alle Reihen zählen zusammen.'],
    pokemon:['Energiekarte antippen, dann die eigene Kreatur.','Grundkarten auf die Bank legen, Entwicklung auf eine passende Kreatur.','Aktive Kreatur wählen und angreifen. Besiegte Gegner bringen Preiskarten.'],
    lorcana:['Eine geeignete Karte pro Zug ins Tintenfass legen.','Mit Tinte Figuren spielen; neue Figuren warten einen Zug.','Figur antippen → Sterne sammeln oder benutzte Gegner herausfordern.'],
    snap:['Karte wählen und an einem von drei Orten verdeckt platzieren.','Auch unbekannte Orte sind spielbar; in Zug 1–3 wird je einer enthüllt.','Mit „Aufdecken“ spielen beide Seiten die Karten aus. Zwei Orte gewinnen.']
  })[this.profile() as 'gwent'|'pokemon'|'lorcana'|'snap']??[]);
  protected readonly guide=computed(()=>{
    if(this.state().phase==='over')return '';
    if(this.state().turn===1)return 'Gegner spielt …';
    if(this.placement()!==null)return 'Tippe die markierte Zielkarte.';
    if(this.selected()!==null){const a=this.own().hand[this.selected()!];if(a&&this.profile()==='pokemon'){
      const kind=this.card(a).creature_kind;return kind==='energy'?'Tippe eine eigene Kreatur für Energie.':kind==='evolution'?'Tippe die passende Kreatur.':'Tippe auf die Bank.';
    }return this.profile()==='lorcana'?'Tinte hinzufügen oder Figur spielen.':'Tippe einen leuchtenden Platz.';}
    if(this.attacking()!==null){if(this.profile()==='pokemon'){const u=this.own().board.find(v=>v.uid===this.attacking());return u?'⚡ '+this.energyText(u)+' / '+(this.card(u.card).attack_energy?.join('+')??'–'):'Angriff oder Wechsel wählen.';}return this.profile()==='lorcana'?'Sterne sammeln oder benutzten Gegner antippen.':'Ziel wählen.';}
    if(this.profile()==='pokemon'&&!this.own().board.some(u=>u.row==='active'))return 'Wähle deine neue aktive Kreatur auf der Bank.';
    if(this.profile()==='lorcana'&&!this.own().charged)return 'Eine deiner Karten als Tinte verwenden.';
    return this.announcement()||'Wähle eine Handkarte oder eine eigene Figur.';
  });
  protected readonly isMatching=computed(()=>this.config().profile==='matching');
  protected readonly moves=computed(()=>this.state().turn===0?legalMoves(this.config(),this.state()):[]);
  protected readonly selected=signal<number|null>(null);
  protected readonly placement=signal<string|null>(null);
  protected readonly attacking=signal<string|null>(null);
  protected readonly detail=signal<string|null>(null);
  protected readonly own=computed(()=>this.state().sides[0]);
  protected readonly enemy=computed(()=>this.state().sides[1]);
  protected readonly valid=computed(()=>validDeck(this.config(),this.draft())&&this.draft().every(id=>this.unlocked(id)));
  protected readonly options=computed(()=>this.moves().filter(m=>(m.kind==='play'||m.kind==='charge')?m.index===this.selected():(m.kind==='attack'||m.kind==='quest'||m.kind==='promote'||m.kind==='retreat')?m.uid===this.attacking():false));
  protected readonly quickOptions=computed(()=>this.options().filter(m=>m.kind==='charge'||m.kind==='quest'||m.kind==='promote'||m.kind==='retreat'||(m.kind==='attack'&&(!m.target||this.profile()==='pokemon'))));
  protected readonly rowPower=rowPower;
  private finished=false;
  constructor(){
    this.run?.trackInteraction({cardDuelReplay:this.saved});
    const host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const detach=new BoardNavigation(host).attach();
    this.touchDrag=new MobileBoardDrag(host,g=>this.dragGhost.set(g),v=>{
      if(this.locked()||this.own().hand[v.index]!==v.id||!this.isPlayable(v.index))return false;
      this.choose(v.index);return true;
    },(v,hit)=>{
      if(this.locked()||this.own().hand[v.index]!==v.id||!this.isPlayable(v.index))return;
      const unit=hit.closest<HTMLElement>('[data-duel-unit]')?.dataset['duelUnit'];
      const row=hit.closest<HTMLElement>('[data-duel-row]')?.dataset['duelRow'];
      if(unit){
        const choices=this.options().filter(m=>m.kind==='play'&&m.target===unit);
        const exact=choices.find(m=>m.kind==='play'&&m.row===row);
        if(exact)this.move(exact);
        else if(choices.length===1)this.move(choices[0]);
        else if(row)this.place(row);
      }else if(hit.closest('[data-duel-discard]'))this.discard();
      else if(row)this.place(row);
    });
    inject(DestroyRef).onDestroy(()=>this.touchDrag.destroy());
    inject(DestroyRef).onDestroy(()=>{detach();clearTimeout(this.timer)});
    effect(()=>{
      const raw=this.replay(),config=this.config(),canonical=this.canonical();
      untracked(()=>this.refresh(config,raw,canonical));
    });
  }
  private refresh(config:DuelConfig,raw:string,canonical:DuelState){
    if(raw===this.priorRaw&&config.seed===this.priorSeed){if(!this.animating())this.shown.set(canonical);return}
    const oldRaw=this.priorRaw,oldSeed=this.priorSeed;
    this.priorRaw=raw;this.priorSeed=config.seed;
    clearTimeout(this.timer);this.queue=[];
    // A resumed/migrated game opens at the saved state without re-playing history.
    if(oldRaw===undefined||!raw||oldSeed!==config.seed){
      this.shown.set(canonical);this.announcement.set('');this.changeAnimation(false);return;
    }
    const before=restoreReplay(config,oldRaw);
    const frames:DuelFrame[]=[];
    restoreReplay(config,raw,frames,before.moves);
    if(!frames.length){this.shown.set(canonical);this.changeAnimation(false);return}
    this.shown.set(before);this.queue=frames;this.changeAnimation(true);this.nextFrame();
  }
  private changeAnimation(value:boolean){
    if(this.animating()!==value){this.animating.set(value);this.animationChanged.emit(value)}
  }
  private nextFrame(){
    if(this.pause?.isOpen()){this.timer=setTimeout(()=>this.nextFrame(),100);return}
    const frame=this.queue.shift();
    if(!frame){this.shown.set(this.canonical());this.changed.set(new Set());this.changeAnimation(false);return}
    const previous=this.state(),next=frame.state;
    const oldUnits=previous.sides.flatMap(p=>p.board);
    this.changed.set(new Set(next.sides.flatMap(p=>p.board).filter(u=>{
      const prev=oldUnits.find(x=>x.uid===u.uid);return !prev||prev.health!==u.health||prev.shield!==u.shield||prev.power+prev.boost!==u.power+u.boost||prev.exhausted!==u.exhausted
    }).map(u=>u.uid)));
    const extras:string[]=[];
    for(const i of [0,1] as const){
      const p=previous.sides[i],n=next.sides[i];const label=i===0?'Du':'Gegner';
      const removed=p.board.length-n.board.length;if(removed>0)extras.push(label+' verliert '+removed+' Karten');
      const damage=p.endurance-n.endurance;if(damage>0)extras.push(label+' −'+damage+' Ausdauer');
      const draw=n.hand.length-p.hand.length;if(draw>0)extras.push(label+' +'+draw+' Handkarten');
    }
    if(next.round>previous.round)extras.push('Neue Runde '+next.round);
    this.announcement.set((frame.actor===null?'':frame.actor===0?'Du: ':'Gegner: ')+frame.text+(extras.length?' · '+extras.join(' · '):''));
    this.shown.set(next);
    const reduceMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.timer=setTimeout(()=>this.nextFrame(),reduceMotion?15:frame.actor===1?260:180);
  }
  protected effectText(id:string):string{
    const c=this.card(id);if(this.isMatching())return c.match_action==='wild'?'Siegel wählen':c.match_action==='skip'?'Gegner setzt aus':c.match_action==='draw_two'?'Gegner zieht zwei':String(c.rank??'');
    const names={damage:'Schaden',heal:'Heilung',boost:'Stärke',draw:'Ziehen',energy:'Energie',stun:'Betäuben',shield:'Schild'};
    return (c.effects??[]).map(e=>names[e.kind]+' '+e.amount).join(' · ');
  }
  protected sealName(seal?:string):string{return this.config().rows.find(r=>r.id===seal)?.label??'Joker'}
  protected topCard():string|undefined{return this.state().matching?.discard.at(-1)}
  protected isPlayable(index:number):boolean{return this.moves().some(m=>(m.kind==='play'||m.kind==='charge')&&m.index===index)}
  protected unitReady(u:Unit):boolean{return this.profile()==='lorcana'?!u.exhausted&&(u.enteredTurn??0)<this.state().turns:!u.exhausted}
  protected hasUnitAction(u:Unit):boolean{return this.moves().some(m=>('uid' in m&&m.uid===u.uid)||('target' in m&&m.target===u.uid))}
  protected boardUnits(side:0|1,row?:string){return this.state().sides[side].board.filter(u=>row===undefined||u.row===row)}
  protected energyText(u:Unit):string{return (u.attached??[]).map(id=>this.card(id).element).join(' · ')||'–'}
  protected siteVisible(row:string):boolean{return locationRevealed(this.config(),this.state(),row)}
  protected siteRevealing(row:string):boolean{return this.profile()==='snap'&&this.config().rows.findIndex(r=>r.id===row)===this.state().turns-1}
  protected rowRule(row:DuelConfig['rows'][number]):string{return row.rule==='first_boost'?'Erste Karte +'+row.amount:row.rule==='power_bonus'?'Jede Karte +'+row.amount:row.rule==='cost_limit'?'Nur bis '+row.amount+' ⚡':''}
  protected pendingAt(row:string):number{return this.own().pending?.filter(u=>u.row===row).length??0}
  protected undo(u:Unit):void{const m=this.moves().find(m=>m.kind==='undo'&&m.uid===u.uid);if(m)this.move(m)}
  protected fillUnit(u:Unit):void{
    if(this.profile()==='pokemon'&&this.own().board.every(v=>v.row!=='active')){
      const m=this.moves().find(m=>m.kind==='promote'&&m.uid===u.uid);if(m){this.move(m);return}
    }this.ownUnit(u);
  }
  protected statText(id:string):string{
    const c=this.card(id);
    switch(this.profile()){
      case 'gwent':return '⚔ '+c.power;
      case 'snap':return '⚡ '+c.cost+'  ·  ⚔ '+c.power;
      case 'lorcana':return (c.inkable?'◇ ':'')+c.cost+' · ⚔ '+c.power+' · ♥ '+c.health+' · ✦ '+c.quest_points;
      case 'pokemon':return c.creature_kind==='energy'?'⚡ '+c.element:c.creature_kind==='evolution'?'↑ '+this.card(c.evolves_from!).label+' · ♥ '+c.health:'♥ '+c.health+' · ⚔ '+c.power;
      default:return '⚡ '+c.cost+' · ⚔ '+c.power+' · ♥ '+c.health;
    }
  }
  protected canPlace(row:string):boolean{return this.options().some(m=>m.kind==='play'&&m.row===row)}
  protected targetable(uid:string):boolean{return this.options().some(m=>(m.kind==='play'||m.kind==='attack')&&m.target===uid&&
    (m.kind==='attack'||this.placement()===null||m.row===this.placement()))}
  protected place(row:string){
    const choices=this.options().filter(m=>m.kind==='play'&&m.row===row);
    if(choices.length===1)this.move(choices[0]);else if(choices.length>1){this.placement.set(row);this.announcement.set('Wähle die Zielkarte.');}
  }
  protected target(unit:Unit){
    const choices=this.options().filter(m=>(m.kind==='play'||m.kind==='attack')&&m.target===unit.uid&&(m.kind==='attack'||this.placement()===null||m.row===this.placement()));
    if(choices.length===1)this.move(choices[0]);else {this.detail.set(unit.card);if(choices.length>1)this.announcement.set('Wähle zuerst eine Reihe.');}
  }
  protected discard(){
    const choices=this.options().filter(m=>m.kind==='play');
    if(choices.length===1)this.move(choices[0]);else if(choices.length>1)this.announcement.set('Wähle das aktive Siegel.');else if(this.topCard())this.detail.set(this.topCard()!);
  }
  protected ownUnit(unit:Unit){if(this.targetable(unit.uid))this.target(unit);else this.attack(unit)}
  protected action(kind:'draw'|'end'|'pass'){const move=this.moves().find(m=>m.kind===kind);if(move)this.move(move)}
  protected hasAction(kind:'draw'|'end'|'pass'):boolean{return this.moves().some(m=>m.kind===kind)}
  protected drop(event:DragEvent,row:string){event.preventDefault();this.place(row)}
  protected drag(event:DragEvent,index:number){if(this.locked()||!this.nativeDrag(index)){event.preventDefault();return}this.choose(index);event.dataTransfer?.setData('text/plain',String(index))}
  protected displayScore(side:0|1):number{const p=this.state().sides[side];return this.isMatching()?p.hand.length:this.profile()==='pokemon'?p.prizeCount??0:this.config().quest_goal!==undefined?p.quest??0:['rows','gwent','snap'].includes(this.profile())?points(this.config(),p):p.endurance}
  protected card(id:string){return this.config().cards.find(c=>c.id===id)!}
  protected asset(id:string){return this.content.assetUrl(this.context(),id)}
  protected unlocked(id:string){const item=this.card(id).unlock_item_id;return !item||(this.context().ownedItems?.[item]??0)>0}
  protected amount(id:string){return this.draft().filter(x=>x===id).length}
  protected change(id:string,delta:number){
    if(this.locked()||!this.config().deckbuilding)return;
    const d=[...this.draft()];if(delta>0&&this.unlocked(id)&&d.length<this.config().player_deck.length&&this.amount(id)<this.config().max_copies)d.push(id);
    if(delta<0&&d.includes(id))d.splice(d.indexOf(id),1);
    this.edited.set(d);
  }
  protected start(){
    if(!this.valid()||this.locked())return;
    pulseHaptic(12,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
    if(this.direct())this.deckStarted.emit(this.draft());
    else this.saved.set(JSON.stringify({deck:this.draft(),actions:[]} satisfies Replay));
  }
  protected touchStart(event:PointerEvent,index:number,id:string){
    this.touchDrag.resetClick(event);
    const left=typeof matchMedia==='function'&&matchMedia('(pointer:coarse) and (orientation:landscape) and (max-height:500px)').matches;
    if(!this.locked()&&this.isPlayable(index))this.touchDrag.start(event,{index,id},this.card(id).label,left?'left':'up')
  }
  protected nativeDrag(index:number){return this.isPlayable(index)&&(typeof matchMedia!=='function'||matchMedia('(pointer:fine)').matches)}
  protected tapCard(event:MouseEvent,index:number){if(this.touchDrag.click(event))this.choose(index)}
  protected choose(index:number){if(this.locked())return;this.attacking.set(null);this.placement.set(null);this.selected.set(index);this.detail.set(this.own().hand[index])}
  protected attack(unit:Unit){if(this.locked())return;this.selected.set(null);this.placement.set(null);this.attacking.set(unit.uid);this.detail.set(unit.card)}
  protected name(uid:string){const u=[...this.own().board,...this.enemy().board].find(u=>u.uid===uid);return u?this.card(u.card).label:uid}
  protected describe(m:Move){
    if(m.kind==='charge')return this.profile()==='lorcana'?'◇ Tinte +1':'Für +1 Energie ablegen';
    if(m.kind==='promote')return 'Aktivieren';
    if(m.kind==='retreat')return 'Wechseln · 1 Energie';
    if(m.kind==='undo')return 'Zurücknehmen';
    if(m.kind==='quest')return '✦ Sterne sammeln';
    if(m.kind==='play')return (this.isMatching()?'Siegel: ':'In ')+this.config().rows.find(r=>r.id===m.row)?.label+(m.target?' → '+this.name(m.target):'');
    if(m.kind==='attack'&&this.profile()==='pokemon')return '⚔ Angreifen';
    if(m.kind==='attack')return 'Angriff → '+(m.target?this.name(m.target):'Gegner');
    return m.kind==='pass'?'Runde passen':'Zug beenden';
  }
  protected move(m:Move){
    this.touchDrag.cancel();
    if(this.locked()||this.finished||!this.moves().some(x=>JSON.stringify(x)===JSON.stringify(m)))return;
    pulseHaptic(m.kind==='attack'?22:10,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
    if(this.direct())this.movePlayed.emit(m);
    else {const r=JSON.parse(this.saved()) as Replay;if(r.actions.length>=MAX_MOVES)return;
      r.actions.push(m);this.saved.set(JSON.stringify(r));}
    this.selected.set(null);this.placement.set(null);this.attacking.set(null);
  }
  protected endMove(pass=false){const m=this.moves().find(x=>x.kind===(pass?'pass':'end'));if(m)this.move(m)}
  protected retry(){if(this.locked())return;this.saved.set('');this.selected.set(null);this.placement.set(null);this.attacking.set(null);this.detail.set(null)}
  protected complete(){
    const s=this.state();if(this.finished||s.phase!=='over'||(s.winner!==0&&!this.config().allow_loss)||this.locked())return;
    this.finished=true;
    this.finish?.({kind:'story',details:{duel_won:s.winner===0,duel_draw:s.winner===null,player_score:s.sides[0].wins,opponent_score:s.sides[1].wins,rounds:s.round,
      player_points:this.displayScore(0),opponent_points:this.displayScore(1)}});
  }
}
