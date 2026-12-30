import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, output, signal } from '@angular/core';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { EpisodeRun } from '../../episode/episode-run';
import { BoardNavigation } from '../assembly/board-navigation';
import { StagePause } from '../../episode/stage-pause';
import { type DuelConfig, type Move, type Replay, type Unit, legalMoves, restoreReplay, validDeck, rowPower, points, MAX_MOVES } from './card-duel.rules';

@Component({
  selector:'qst-card-duel',
  templateUrl:'./card-duel.html',
  styleUrl:'./card-duel.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{class:'episode-stage-fill'},
})
export class CardDuel {
  readonly config=input.required<DuelConfig>();
  readonly context=input.required<EventContext>();
  /** Direct game owns the journal; an episode owns its usual interaction save. */
  readonly externalReplay=input<string|null>(null);
  readonly busy=input(false);
  readonly deckStarted=output<readonly string[]>();
  readonly movePlayed=output<Move>();
  protected readonly direct=computed(()=>this.externalReplay()!==null);
  private readonly replay=computed(()=>this.externalReplay()??this.saved());
  private readonly content=inject(ContentService);
  private readonly run=inject(EpisodeRun, {optional:true});
  private readonly pause=inject(StagePause, {optional:true});
  private readonly finish=this.run?.bindFinish(()=>this.context().output);
  private readonly saved=signal('');
  private readonly edited=signal<string[]|null>(null);
  protected readonly draft=computed(()=>this.edited()??this.config().player_deck);
  protected readonly state=computed(()=>restoreReplay(this.config(),this.replay()));
  protected readonly moves=computed(()=>this.state().turn===0?legalMoves(this.config(),this.state()):[]);
  protected readonly selected=signal<number|null>(null);
  protected readonly attacking=signal<string|null>(null);
  protected readonly detail=signal<string|null>(null);
  protected readonly own=computed(()=>this.state().sides[0]);
  protected readonly enemy=computed(()=>this.state().sides[1]);
  protected readonly valid=computed(()=>validDeck(this.config(),this.draft())&&this.draft().every(id=>this.unlocked(id)));
  protected readonly options=computed(()=>this.moves().filter(m=>m.kind==='play'?m.index===this.selected():m.kind==='attack'?m.uid===this.attacking():false));
  protected readonly rowPower=rowPower;
  private finished=false;
  constructor(){
    this.run?.trackInteraction({cardDuelReplay:this.saved});
    const detach=new BoardNavigation(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement).attach();
    inject(DestroyRef).onDestroy(detach);
  }
  protected card(id:string){return this.config().cards.find(c=>c.id===id)!}
  protected asset(id:string){return this.content.assetUrl(this.context(),id)}
  protected unlocked(id:string){const item=this.card(id).unlock_item_id;return !item||(this.context().ownedItems?.[item]??0)>0}
  protected amount(id:string){return this.draft().filter(x=>x===id).length}
  protected change(id:string,delta:number){
    if((this.pause?.isOpen()||this.busy())||!this.config().deckbuilding)return;
    const d=[...this.draft()];if(delta>0&&this.unlocked(id)&&d.length<this.config().player_deck.length&&this.amount(id)<this.config().max_copies)d.push(id);
    if(delta<0&&d.includes(id))d.splice(d.indexOf(id),1);
    this.edited.set(d);
  }
  protected start(){
    if(!this.valid()||(this.pause?.isOpen()||this.busy()))return;
    if(this.direct())this.deckStarted.emit(this.draft());
    else this.saved.set(JSON.stringify({deck:this.draft(),actions:[]} satisfies Replay));
  }
  protected choose(index:number){this.attacking.set(null);this.selected.set(index);this.detail.set(this.own().hand[index])}
  protected attack(unit:Unit){this.selected.set(null);this.attacking.set(unit.uid);this.detail.set(unit.card)}
  protected name(uid:string){const u=[...this.own().board,...this.enemy().board].find(u=>u.uid===uid);return u?this.card(u.card).label:uid}
  protected describe(m:Move){
    if(m.kind==='play')return 'In '+this.config().rows.find(r=>r.id===m.row)?.label+(m.target?' → '+this.name(m.target):'');
    if(m.kind==='attack')return 'Angriff → '+(m.target?this.name(m.target):'Gegner');
    return m.kind==='pass'?'Runde passen':'Zug beenden';
  }
  protected move(m:Move){
    if((this.pause?.isOpen()||this.busy())||this.finished||!this.moves().some(x=>JSON.stringify(x)===JSON.stringify(m)))return;
    if(this.direct())this.movePlayed.emit(m);
    else {const r=JSON.parse(this.saved()) as Replay;if(r.actions.length>=MAX_MOVES)return;
      r.actions.push(m);this.saved.set(JSON.stringify(r));}
    this.selected.set(null);this.attacking.set(null);
  }
  protected endMove(pass=false){const m=this.moves().find(x=>x.kind===(pass?'pass':'end'));if(m)this.move(m)}
  protected retry(){this.saved.set('');this.selected.set(null);this.attacking.set(null);this.detail.set(null)}
  protected complete(){
    const s=this.state();if(this.finished||s.phase!=='over'||(s.winner!==0&&!this.config().allow_loss)||(this.pause?.isOpen()||this.busy()))return;
    this.finished=true;
    this.finish?.({kind:'story',details:{duel_won:s.winner===0,duel_draw:s.winner===null,player_score:s.sides[0].wins,opponent_score:s.sides[1].wins,rounds:s.round,
      player_points:this.config().profile==='rows'?points(this.config(),s.sides[0]):s.sides[0].endurance,opponent_points:this.config().profile==='rows'?points(this.config(),s.sides[1]):s.sides[1].endurance}});
  }
}
