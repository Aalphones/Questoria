import { CardFoil } from '../../../ui/card-foil/card-foil';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { pulseHaptic } from '../../../services/haptics';
import { GameSound } from '../../../services/game-sound.service';
import { InputModeService } from '../../../services/input-mode.service';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { EpisodeRun } from '../../episode/episode-run';
import { CardHandDrag, resolveCardDrop, targetFromElement, type HandDragGhost, type HandDragSource, type DuelDropDecision } from './card-drop';
import { BoardNavigation } from '../assembly/board-navigation';
import { StagePause } from '../../episode/stage-pause';
import { type DuelConfig, type DuelState, type DuelFrame, type Move, type Replay, type Unit, legalMoves, restoreReplay, validDeck, rowPower, points, locationRevealed, MAX_MOVES } from './card-duel.rules';

interface BoardEffect { kind:'arrival'|'reveal'|'damage'|'boost'|'energy'|'evolve'|'quest'|'attack'; mark:string }
interface VanishedCard { uid:string; card:string; x:number; y:number; width:number; height:number }

@Component({
  selector:'qst-card-duel',
  imports:[SolvedTransition,NgTemplateOutlet,CardFoil],
  templateUrl:'./card-duel.html',
  styleUrls:['./card-duel.scss','./card-duel-legacy-mobile.scss','./card-duel-faithful.scss','./card-duel-profiles.scss','./card-duel-responsive.scss','./card-duel-visual.scss','./card-duel-visual-board.scss','./card-duel-visual-responsive.scss','./card-duel-drop.scss'],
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
  protected readonly dragGhost=signal<HandDragGhost|null>(null);
  protected readonly handScroll=signal({previous:false,next:false,vertical:false});
  private readonly touchDrag:CardHandDrag;
  protected readonly direct=computed(()=>this.externalReplay()!==null);
  private readonly replay=computed(()=>this.externalReplay()??this.saved());
  private readonly host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly content=inject(ContentService);
  private readonly sound=inject(GameSound);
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
  protected readonly effects=signal<Readonly<Record<string,BoardEffect>>>({});
  protected readonly vanished=signal<readonly VanishedCard[]>([]);
  protected readonly moment=signal('');
  protected readonly pileEffect=signal('');
  protected readonly helpOpen=signal(false);
  protected readonly inspectOpen=signal(false);
  protected readonly changed=signal<ReadonlySet<string>>(new Set());
  private priorRaw:string|undefined;
  private priorSeed:number|undefined;
  private timer:ReturnType<typeof setTimeout>|undefined;
  private queue:DuelFrame[]=[];
  protected readonly locked=computed(()=>this.busy()||this.animating()||!!this.pause?.isOpen()||(this.shown()!==null&&this.shown()!==this.canonical()));
  protected readonly profile=computed(()=>this.config().profile);
  protected readonly faithful=computed(()=>['gwent','pokemon','lorcana','snap'].includes(this.profile()));
  protected readonly purpose=computed(()=>({
    gwent:'2 Runden gewinnen',pokemon:'Alle Preiskarten holen',lorcana:(this.config().quest_goal??20)+' Sternpunkte sammeln',
    snap:'2 von 3 Orten gewinnen',matching:'Alle Karten ablegen',rows:'Mehr Reihen gewinnen',endurance:this.config().quest_goal?'Sternziel erreichen':'Ausdauer des Gegners senken'
  })[this.profile()]);
  protected readonly quickGuide=computed(()=>({
    gwent:[['▤','➜','⚔','Karte legen'],['⏸','➜','▤','Karten sparen'],['⚔','＋','◆','Gesamtkraft']],
    pokemon:[['⚡','➜','♥','Energie anlegen'],['▤','↑','✦','Entwickeln'],['⚔','➜','◆','Preise holen']],
    lorcana:[['▤','➜','◇','Tinte'],['◇','➜','♟','Figur spielen'],['♟','➜','✦','Sterne sammeln']],
    snap:[['▤','➜','▧','Verdeckt legen'],['❔','➜','✦','Orte enthüllen'],['▧','➜','⚔','Aufdecken']],
    matching:[['●','＝','●','Farbe'],['2','＝','2','Zahl'],['▤','➜','✦','Ablegen']],
    rows:[['▤','➜','⚔','Reihe besetzen'],['⚔','➜','◆','Reihen gewinnen'],['⏸','➜','▤','Karten sparen']],
    endurance:[['⚡','➜','♟','Karte spielen'],['♟','➜','⚔','Angreifen'],['⚔','➜','♥','Ausdauer senken']]
  })[this.profile()]);
  protected readonly instructions=computed(()=>({
    gwent:['Wähle eine Karte und eine Reihe.','Spare Karten für die nächste Runde, indem du passt.','Die Stärke aller Reihen zählt zusammen.'],
    pokemon:['Energie einmal je Zug anlegen.','Grundkarte auf die Bank, Entwicklung auf eine passende Kreatur.','Aktive Kreatur wählen und angreifen. K. o. bringt eine Preiskarte.'],
    lorcana:['Eine markierte Karte je Zug in Tinte verwandeln.','Neue Figuren warten einen Zug.','Sterne sammeln oder benutzte Gegner angreifen.'],
    snap:['Karten verdeckt platzieren und ggf. zurücknehmen.','In Zügen 1–3 werden die Orte enthüllt.','Beim Aufdecken spielen beide Seiten ihre Karten aus.'],
    matching:['Gleiches Siegel oder gleiche Zahl ablegen.','Falls nötig vom Stapel nachziehen.','Sonderkarten ändern die Regeln.'],
    rows:['Karten in Reihen ausspielen.','Mehr gewonnene Reihen entscheiden.','Passen spart Karten für später.'],
    endurance:['Mit Energie Karten spielen.','Eigene Figur wählen und Gegner derselben Reihe angreifen.','Bei freier Reihe direkt angreifen.']
  })[this.profile()]);
  protected readonly guide=computed(()=>{
    if(this.state().phase==='over')return '';
    if(this.state().turn===1)return 'Gegner spielt …';
    if(this.dragGhost())return this.dragGhost()!.decision?'Hier loslassen':'Ziehe zum leuchtenden Ziel';
    if(this.placement()!==null)return 'Tippe die markierte Zielkarte.';
    if(this.selected()!==null&&!this.options().length)return 'Noch nicht spielbar';
    if(this.selected()!==null&&this.isMatching())return 'Auf Ablage oder passendes Siegel';
    if(this.selected()!==null){const a=this.own().hand[this.selected()!];if(a&&this.profile()==='pokemon'){
      const kind=this.card(a).creature_kind;return kind==='energy'?'Tippe eine eigene Kreatur für Energie.':kind==='evolution'?'Tippe die passende Kreatur.':'Tippe auf die Bank.';
    }return this.profile()==='lorcana'?'Tinte hinzufügen oder Figur spielen.':'Tippe einen leuchtenden Platz.';}
    if(this.attacking()!==null){if(this.profile()==='pokemon'){const u=this.own().board.find(v=>v.uid===this.attacking());return u?'⚡ '+this.energyText(u)+' / '+(this.card(u.card).attack_energy?.join('+')??'–'):'Angriff oder Wechsel wählen.';}return this.profile()==='lorcana'?'Sterne sammeln oder benutzten Gegner antippen.':'Ziel wählen.';}
    if(this.profile()==='pokemon'&&!this.own().board.some(u=>u.row==='active'))return 'Wähle deine neue aktive Kreatur auf der Bank.';
    if(this.profile()==='lorcana'&&!this.own().charged)return 'Eine deiner Karten als Tinte verwenden.';
    if(!this.moves().some(m=>m.kind==='play'||m.kind==='charge'||m.kind==='attack'||m.kind==='quest'||m.kind==='promote'||m.kind==='retreat')){
      if(this.hasAction('draw'))return 'Vom Stapel ziehen';
      if(this.hasAction('pass')&&!this.hasAction('end'))return 'Runde passen';
      if(this.hasAction('end'))return this.profile()==='snap'?'Aufdecken':'Zug beenden';
    }
    return 'Karte ziehen oder antippen';
  });
  protected readonly cueIcon=computed(()=>this.state().turn===1?'◷':this.placement()!==null?'◎':this.attacking()!==null?'⚔':this.selected()!==null?'➜':this.profile()==='lorcana'&&!this.own().charged?'◇':'▤');
  protected readonly inspectCard=computed(()=>{const id=this.detail();return id?this.config().cards.find(c=>c.id===id)??null:null});
  protected toggleInspect(){if(this.inspectCard()){this.helpOpen.set(false);this.inspectOpen.update(v=>!v);}}
  protected toggleHelp(){this.inspectOpen.set(false);this.helpOpen.update(v=>!v);}
  protected closeInspect(){this.inspectOpen.set(false);}
  protected readonly detailsFor=computed(()=>this.inspectCard()?this.effectText(this.inspectCard()!.id):'');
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
  private priorFocus:HTMLElement|null=null;
  constructor(){
    this.run?.trackInteraction({cardDuelReplay:this.saved});
    effect((onCleanup)=>{
      const open=this.helpOpen()||this.inspectOpen();
      if(open){
        this.priorFocus=this.host.ownerDocument.activeElement as HTMLElement|null;
        const timer=setTimeout(()=>this.host.querySelector<HTMLButtonElement>('.close-inspector')?.focus(),0);
        onCleanup(()=>clearTimeout(timer));
      }else if(this.priorFocus){
        const previous=this.priorFocus;this.priorFocus=null;
        const timer=setTimeout(()=>{if(previous.isConnected)previous.focus();},0);
        onCleanup(()=>clearTimeout(timer));
      }
    });

    const host=this.host;
    const detach=new BoardNavigation(host).attach();
    const back=(event:KeyboardEvent)=>{if(event.key==='Escape')this.cancelChoice(event);};host.addEventListener('keydown',back);inject(DestroyRef).onDestroy(()=>host.removeEventListener('keydown',back));
    this.touchDrag=new CardHandDrag(host,g=>this.dragGhost.set(g),source=>{
      if(!this.validDragSource(source))return false;
      this.choose(source.index);return true;
    },(source,hit)=>{
      if(!this.validDragSource(source))return null;
      const target=targetFromElement(hit);
      return target?resolveCardDrop(this.moves(),source.index,target):null;
    },(source,decision)=>this.acceptDrop(source,decision),()=>this.clearDragSelection());
    effect(onCleanup=>{
      const phase=this.state().phase;
      const count=this.own().hand.length; // refresh when cards are dealt or leave the tray
      let observer:ResizeObserver|undefined;
      const update=()=>{
        if(phase==='deck'||!count){this.handScroll.set({previous:false,next:false,vertical:false});return;}
        const hand=this.host.querySelector<HTMLElement>('.hand');
        if(!hand)return;
        this.updateHandScroll();
        if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>this.updateHandScroll());observer.observe(hand);}
      };
      const timer=setTimeout(update,0);
      onCleanup(()=>{clearTimeout(timer);observer?.disconnect();});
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
    this.touchDrag.cancel();
    clearTimeout(this.timer);this.queue=[];
    // A resumed/migrated game opens at the saved state without re-playing history.
    if(oldRaw===undefined||!raw||oldSeed!==config.seed){
      this.shown.set(canonical);this.announcement.set('');this.effects.set({});this.vanished.set([]);this.moment.set('');this.pileEffect.set('');this.changeAnimation(false);return;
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
    if(!frame){this.shown.set(this.canonical());this.changed.set(new Set());this.effects.set({});this.vanished.set([]);this.moment.set('');this.pileEffect.set('');this.changeAnimation(false);return}
    const previous=this.state(),next=frame.state;
    const oldUnits=previous.sides.flatMap(p=>p.board);
    const newUnits=next.sides.flatMap(p=>p.board), fx:Record<string,BoardEffect>={};
    const reduceMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gone:VanishedCard[]=[];
    const board=this.host.querySelector('.duel')?.getBoundingClientRect();
    for(const u of newUnits){
      const before=oldUnits.find(x=>x.uid===u.uid);
      if(!before){const wasPending=previous.sides.some(p=>p.pending?.some(v=>v.uid===u.uid));fx[u.uid]={kind:wasPending||this.profile()==='snap'?'reveal':'arrival',mark:wasPending?'✦':'＋'};}
      else if(before.card!==u.card)fx[u.uid]={kind:'evolve',mark:'↑'};
      else if((before.attached?.length??0)<(u.attached?.length??0))fx[u.uid]={kind:'energy',mark:'⚡ +1'};
      else if(before.health>u.health)fx[u.uid]={kind:'damage',mark:'−'+(before.health-u.health)};
      else if(before.power+before.boost<u.power+u.boost)fx[u.uid]={kind:'boost',mark:'+'+(u.power+u.boost-before.power-before.boost)};
    }
    if(frame.move.kind==='quest'){const uid=frame.move.uid,actor=frame.actor??0;
      fx[uid]={kind:'quest',mark:'✦ +'+((next.sides[actor].quest??0)-(previous.sides[actor].quest??0))};}
    if(frame.move.kind==='attack'){fx[frame.move.uid]??={kind:'attack',mark:'⚔'};}
    if(board&&!reduceMotion)for(const u of oldUnits.filter(v=>!newUnits.some(n=>n.uid===v.uid))){
      const rect=this.host.querySelector<HTMLElement>('[data-duel-unit="'+u.uid+'"]')?.getBoundingClientRect();
      if(rect&&rect.width&&rect.height)gone.push({uid:u.uid,card:u.card,x:rect.left-board.left,y:rect.top-board.top,width:rect.width,height:rect.height});
    }
    for(const u of next.sides.flatMap(p=>p.pending??[]))if(!previous.sides.some(p=>p.pending?.some(v=>v.uid===u.uid)))fx[u.uid]={kind:'arrival',mark:'▧'};
    this.effects.set(fx);this.vanished.set(gone);
    this.pileEffect.set(this.isMatching()&&frame.move.kind==='play'?'arrival':'');

    const actor=frame.actor??0;
    this.moment.set(next.round>previous.round?'◆ Runde '+next.round:frame.move.kind==='charge'?'◇ +1':frame.move.kind==='draw'?'▤ +1':
      this.profile()==='snap'&&frame.move.kind==='end'?'✦ Aufdecken':this.isMatching()&&frame.move.kind==='play'?'✦':
      (next.sides[actor].prizeCount??0)>(previous.sides[actor].prizeCount??0)?'◆ +1':'');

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
    const marked=Object.keys(fx).length>0||gone.length>0||!!this.moment();
    // Sound follows the actual revealed/replayed move, never an illegal drop or restored history.
    if(marked){
      const gain=frame.move.kind==='charge'||frame.move.kind==='quest'||Object.values(fx).some(v=>v.kind==='energy'||v.kind==='evolve'||v.kind==='boost');
      this.sound.play(gain?'collect':'tap');
    }

    this.timer=setTimeout(()=>this.nextFrame(),reduceMotion?15:marked?430:frame.actor===1?225:170);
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
  protected cardStats(id:string):readonly {icon:string;value:string;kind:string;label:string;color?:string}[]{
    const c=this.card(id),p=this.profile();
    const make=(icon:string,value:number|string,kind:string,label:string,color?:string)=>({icon,value:String(value),kind,label,color});
    if(p==='matching')return [make('●',this.sealName(c.seal),'seal','Siegel',this.elementColor(c.seal??'joker')),make('',c.match_action==='wild'?'★':c.match_action==='draw_two'?'+2':c.match_action==='skip'?'↷':c.rank??0,'rank',this.effectText(id))];
    if(p==='gwent')return [make('⚔',c.power,'power','Stärke')];
    if(p==='pokemon'){
      if(c.creature_kind==='energy')return [make('⚡',c.element??'','energy','Element',this.elementColor(c.element??''))];
      return [make('♥',c.health,'health','Leben'),make('⚔',c.power,'power','Angriff'),...(c.creature_kind==='evolution'?[make('↑','', 'evolve','Entwicklung')]:[])];
    }
    return [make(p==='lorcana'?'◇':'⚡',c.cost,'energy','Kosten'),make('⚔',c.power,'power','Stärke'),
      ...(p==='snap'?[]:[make('♥',c.health,'health','Leben')]),...(c.quest_points?[make('✦',c.quest_points,'quest','Sternpunkte')]:[])];
  }
  protected energyPips(u:Unit):readonly {element:string;matched:boolean}[]{
    const supply=(u.attached??[]).map(id=>this.card(id).element??'');
    const req=this.card(u.card).attack_energy??[];
    return req.map(element=>{const i=supply.indexOf(element);if(i>=0)supply.splice(i,1);return {element,matched:i>=0};});
  }
  protected elementColor(element:string):string{
    let h=0;for(let i=0;i<element.length;i++)h=(h*31+element.charCodeAt(i))%360;
    return 'hsl('+h+' 65% 58%)';
  }
  protected countMarkers(n:number|undefined):number[]{return Array.from({length:Math.min(12,n??0)},(_,i)=>i);}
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
  protected place(row:string,event?:MouseEvent){
    const index=this.selected();if(index===null)return;
    const decision=resolveCardDrop(this.moves(),index,{kind:'row',row});
    if(decision?.kind==='move')this.move(decision.move);
    else if(decision?.kind==='target'){this.placement.set(row);this.announcement.set('Zielkarte wählen');if(event?.detail===0)this.focusChoice('[data-duel-unit].targetable');}
  }
  protected cancelChoice(event?:Event):boolean{
    if(event?.defaultPrevented)return false;
    if(this.helpOpen())this.helpOpen.set(false);
    else if(this.inspectOpen())this.inspectOpen.set(false);
    else if(this.selected()!==null||this.attacking()!==null||this.placement()!==null||this.dragGhost()){this.touchDrag.cancel();this.clearDragSelection();this.announcement.set('Auswahl aufgehoben');this.focusChoice('.hand-card');}
    else if(this.direct()){const exit=this.host.closest('qst-single-game')?.querySelector<HTMLElement>('.summary button,.game-exit button');if(!exit)return false;exit.focus();}
    else return false;
    event?.preventDefault();event?.stopPropagation();return true;
  }
  private focusChoice(selector:string):void{setTimeout(()=>{if(!this.host.isConnected)return;const target=[...this.host.querySelectorAll<HTMLButtonElement>(selector)].find(b=>!b.disabled&&b.getClientRects().length>0);target?.focus({preventScroll:true});},0);}

  protected target(unit:Unit){
    const choices=this.options().filter(m=>(m.kind==='play'||m.kind==='attack')&&m.target===unit.uid&&(m.kind==='attack'||this.placement()===null||m.row===this.placement()));
    if(choices.length===1)this.move(choices[0]);else {this.detail.set(unit.card);if(choices.length>1)this.announcement.set('Wähle zuerst eine Reihe.');else this.inspectOpen.set(true);}
  }
  protected discard(){
    const choices=this.options().filter(m=>m.kind==='play');
    if(choices.length===1)this.move(choices[0]);else if(choices.length>1)this.announcement.set('Wähle das aktive Siegel.');else if(this.topCard())this.detail.set(this.topCard()!);
  }
  protected ownUnit(unit:Unit){if(this.targetable(unit.uid))this.target(unit);else if(this.moves().some(m=>'uid' in m&&m.uid===unit.uid))this.attack(unit);else {this.detail.set(unit.card);this.inspectOpen.set(true);}}
  protected canCharge():boolean{return this.quickOptions().some(m=>m.kind==='charge');}
  protected chargeSelected():void{const m=this.quickOptions().find(m=>m.kind==='charge');if(m)this.move(m);}
  protected action(kind:'draw'|'end'|'pass'){const move=this.moves().find(m=>m.kind===kind);if(move)this.move(move)}
  protected hasAction(kind:'draw'|'end'|'pass'):boolean{return this.moves().some(m=>m.kind===kind)}
  private validDragSource(source:HandDragSource):boolean{
    return !this.locked()&&!this.helpOpen()&&!this.inspectOpen()&&
      this.own().hand[source.index]===source.id&&this.isPlayable(source.index)&&!this.finished;
  }
  private clearDragSelection():void{
    this.selected.set(null);this.placement.set(null);this.attacking.set(null);
  }
  private acceptDrop(source:HandDragSource,decision:DuelDropDecision):void{
    if(!this.validDragSource(source)||this.selected()!==source.index){this.clearDragSelection();return;}
    if(decision.kind==='move'){this.move(decision.move);return;}
    if(decision.kind==='target'){this.placement.set(decision.row);this.announcement.set('Zielkarte wählen');return;}
    this.announcement.set('Siegel wählen');
  }
  protected updateHandScroll():void{
    const hand=this.host.querySelector<HTMLElement>('.hand');if(!hand)return;
    const vertical=typeof matchMedia==='function'&&matchMedia('(orientation:landscape) and (max-height:500px)').matches;
    const offset=vertical?hand.scrollTop:hand.scrollLeft;
    const maximum=vertical?hand.scrollHeight-hand.clientHeight:hand.scrollWidth-hand.clientWidth;
    const next={previous:offset>2,next:offset<maximum-2,vertical};
    const before=this.handScroll();if(before.previous!==next.previous||before.next!==next.next||before.vertical!==next.vertical)this.handScroll.set(next);
  }
  protected scrollHand(direction:-1|1):void{
    const hand=this.host.querySelector<HTMLElement>('.hand');if(!hand)return;
    const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vertical=this.handScroll().vertical;
    const distance=Math.max(50,(vertical?hand.clientHeight:hand.clientWidth)*.85)*direction;
    hand.scrollBy({top:vertical?distance:0,left:vertical?0:distance,behavior:reduced?'instant':'smooth'});
  }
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
    const source={index,id};
    if(!this.locked()&&!this.helpOpen()&&!this.inspectOpen()&&this.own().hand[index]===id&&!this.finished)this.touchDrag.start(event,source);
  }
  protected tapCard(index:number,event?:MouseEvent){if(this.selected()===index){this.clearDragSelection();return;}this.choose(index);if(event?.detail===0&&this.isPlayable(index))this.focusChoice('[data-duel-unit].targetable,button[data-duel-zone].allowed,button[data-duel-charge]:not(:disabled),button[data-duel-discard]:not(:disabled)');}
  protected choose(index:number){if(this.locked())return;this.inspectOpen.set(false);this.attacking.set(null);this.placement.set(null);this.selected.set(index);this.detail.set(this.own().hand[index])}
  protected attack(unit:Unit){if(this.locked())return;if(this.attacking()===unit.uid){this.toggleInspect();return;}this.inspectOpen.set(false);this.selected.set(null);this.placement.set(null);this.attacking.set(unit.uid);this.detail.set(unit.card)}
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
    if(this.helpOpen()||this.inspectOpen()||this.locked()||this.finished||!this.moves().some(x=>JSON.stringify(x)===JSON.stringify(m)))return;
    pulseHaptic(m.kind==='attack'?22:10,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
    if(this.direct())this.movePlayed.emit(m);
    else {const r=JSON.parse(this.saved()) as Replay;if(r.actions.length>=MAX_MOVES)return;
      r.actions.push(m);this.saved.set(JSON.stringify(r));}
    this.inspectOpen.set(false);this.selected.set(null);this.placement.set(null);this.attacking.set(null);
  }
  protected endMove(pass=false){const m=this.moves().find(x=>x.kind===(pass?'pass':'end'));if(m)this.move(m)}
  protected retry(){if(this.locked())return;this.inspectOpen.set(false);this.saved.set('');this.selected.set(null);this.placement.set(null);this.attacking.set(null);this.detail.set(null)}
  protected complete(){
    const s=this.state();if(this.finished||s.phase!=='over'||(s.winner!==0&&!this.config().allow_loss)||this.locked())return;
    this.finished=true;
    this.finish?.({kind:'story',details:{duel_won:s.winner===0,duel_draw:s.winner===null,player_score:s.sides[0].wins,opponent_score:s.sides[1].wins,rounds:s.round,
      player_points:this.displayScore(0),opponent_points:this.displayScore(1)}});
  }
}
