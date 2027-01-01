import { FullscreenService } from '../../services/fullscreen.service';
import { settleGameCheckpoint } from '../../services/game-checkpoint';
import { BoardNavigation } from '../events/assembly/board-navigation';
import { InputModeService } from '../../services/input-mode.service';
import {campaignFor} from '../../services/strategy-core/campaign';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, effect, inject, input, signal, viewChild, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { WorldContext } from '../../models/content.types';
import type { EventContext } from '../../models/event-runtime.types';
import type { WorldActionInput } from '../../models/world-actions.types';
import { ContentService } from '../../services/content.service';
import { NO_PERKS } from '../../services/perks.rules';
import { ProgressService } from '../../services/progress.service';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { SettingsGlyph } from '../../ui/icon/settings-glyph';
import { closeLocalOptions, localOptionsTrigger, openLocalOptions } from '../../ui/game-menu/local-game-options';
import { StagePause } from '../episode/stage-pause';
import { MicroRally } from '../events/micro-rally/micro-rally';
import { HillSingle } from './hill-single';
import { Strategy } from '../events/strategy/strategy';
import { CardDuel } from '../events/card-duel/card-duel';
import type { Move } from '../events/card-duel/card-duel.rules';
import { duelFor, EMPTY_SINGLE_GAME, isSingleGameConfig, stepCount, type RallyInputBatch } from './single-game.types';

@Component({
  selector:'qst-single-game',imports:[RouterLink,CardDuel,MicroRally,HillSingle,Strategy,ContentError,GameMenu,SettingsGlyph],templateUrl:'./single-game.html',styleUrl:'./single-game.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
  providers: [StagePause],
  host: { 'data-game-surface': '', '(keydown.escape)':'escapeMenu($event)' },
})
export class SingleGame {
  readonly themeId=input.required<string>();
  readonly world=input<WorldContext|null>(null);
  private readonly content=inject(ContentService);
  private readonly progress=inject(ProgressService);
  private readonly actions=inject(WorldActions);
  protected readonly config=computed(()=>{
    const w=this.world();
    return isSingleGameConfig(w?.single_game)?w.single_game:null;
  });
  protected readonly inventory=computed(()=>this.progress.worldProgressOf(this.themeId()));
  protected readonly stats=computed(()=>this.inventory().singleGame??EMPTY_SINGLE_GAME);
  protected readonly match=computed(()=>this.stats().match);
  protected readonly setup=signal(false);
  protected readonly busy=signal(false);
  protected readonly cardAnimating=signal(false);
  protected readonly error=signal('');
  protected readonly confirmAbandon=signal(false);
  protected readonly starting=computed(()=>this.setup()||!this.match()||this.match()?.phase==='abandoned');
  protected readonly replay=computed(()=>this.starting()?'':this.match()?.replay??'');
  protected readonly duel=computed(()=>{const g=this.config();return g?.kind==='card_duel'?duelFor(g,this.stats().serial+(this.starting()?1:0)):null});
  protected readonly faithfulActive=computed(()=>!!this.duel()&&!this.starting()&&this.match()?.phase==='active');
  protected readonly hill=computed(()=>{const g=this.config();return g?.kind==='hill_climb'?g:null;});
  protected readonly strategy=computed(()=>{const g=this.config();return g?.kind==='strategy_simulation'?g.config:null;});
  protected readonly strategyCampaign=computed(()=>{const c=this.strategy();return c?campaignFor(c,this.inventory().strategyCampaigns):undefined;});
  protected readonly freshStrategy=signal(false);
  protected readonly strategyActive=computed(()=>!!this.strategy()&&!this.starting()&&this.match()?.phase==='active');
  protected readonly rally=computed(()=>{const g=this.config();return g?.kind==='micro_rally'?g.config:null;});
  protected readonly rallyActive=computed(()=>!!this.rally()&&!this.starting()&&this.match()?.phase==='active');
  protected readonly playing=computed(()=>this.faithfulActive()||this.strategyActive()||this.rallyActive()||(!this.starting()&&this.cardAnimating()));
  protected readonly stage=inject(StagePause);
  private readonly hillScreen=viewChild(HillSingle);
  protected readonly localOptions=signal(false);
  protected readonly galaxyLink:readonly string[]=['/'];
  private readonly gameHost=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly context=computed<EventContext|null>(()=>{const w=this.world();return w?{world_id:w.world_id,release_id:w.release_id,motionCatalog:w.economy?.motion,difficultyLevelId:'',powers:[],perks:NO_PERKS,ownedItems:this.inventory().items}:null});
  protected readonly ready=computed(()=>!!this.config()&&this.inventory().releaseId===this.world()?.release_id);
  protected readonly equipped=computed(()=>this.config()?.cosmetics?.find(c=>c.id===this.stats().equipped&&(!c.unlock_item_id||(this.inventory().items[c.unlock_item_id]??0)>0)));
  protected readonly hasCity=computed(()=>!!this.world()?.base_id);
  constructor(){
    const host=this.gameHost,mode=inject(InputModeService),destroy=inject(DestroyRef),fullscreen=inject(FullscreenService);
    const checkpoint=()=>this.actions.notifyPending(this.themeId());
    const input=()=>this.stage.deliberateInput();
    for(const name of ['pointerdown','keydown','click'])host.addEventListener(name,input,true);
    const hidden=()=>{if(host.ownerDocument.hidden){checkpoint();queueMicrotask(checkpoint);}};
    host.ownerDocument.addEventListener('visibilitychange',hidden);host.ownerDocument.defaultView?.addEventListener('pagehide',checkpoint);
    destroy.onDestroy(()=>{host.ownerDocument.removeEventListener('visibilitychange',hidden);host.ownerDocument.defaultView?.removeEventListener('pagehide',checkpoint);for(const name of ['pointerdown','keydown','click'])host.removeEventListener(name,input,true);});
    let wasFullscreen=fullscreen.active();
    effect(()=>{const active=fullscreen.active();if(wasFullscreen&&!active)untracked(()=>{if(this.hillScreen())this.hillScreen()?.pauseAfterFullscreen();else if(this.playing()&&!this.stage.isOpen())this.openMenu();});wasFullscreen=active;});
    const inChild=()=>{const active=host.ownerDocument.activeElement;return !!active?.closest('qst-card-duel,qst-strategy,qst-micro-rally,qst-hill-single')||active===host.ownerDocument.body&&!!(this.duel()||this.rally()||this.hill()||this.strategyActive());};
    destroy.onDestroy(new BoardNavigation(host,true,{blocked:()=>this.stage.isOpen()||inChild(),cancel:()=>{if(this.confirmAbandon()){this.confirmAbandon.set(false);return true;}return false;}}).attach());
    effect(()=>{if(!this.playing()&&!this.hill()){this.stage.isOpen.set(false);this.confirmAbandon.set(false)}});
    effect(cleanup=>{if(this.match()?.phase!=='finished'||this.cardAnimating()||this.starting()||mode.mode()!=='gamepad')return;const timer=setTimeout(()=>host.querySelector<HTMLButtonElement>('.summary button')?.focus(),0);cleanup(()=>clearTimeout(timer));});
  }
  protected openMenu():void{
    if(!this.playing()||closeLocalOptions(this.gameHost))return;
    this.localOptions.set(!!localOptionsTrigger(this.gameHost));
    this.stage.isOpen.set(true);
    if(this.strategyActive())void this.strategyFlush();else this.actions.notifyPending(this.themeId());
  }
  prepareGameNavigation(back:boolean):boolean|Promise<boolean>{
    const hill=this.hillScreen();if(hill)return hill.prepareGameNavigation(back);
    if(!this.playing())return true;
    if(back&&!this.stage.allowBack(()=>this.openMenu()))return false;
    this.stage.isOpen.set(true);
    return settleGameCheckpoint(()=>this.busy(),()=>this.actions.notifyPending(this.themeId()));
  }
  protected launchOptions():void{openLocalOptions(this.gameHost)}
  protected escapeMenu(event:Event):void{
    if(event.defaultPrevented||!this.playing()||this.stage.isOpen())return;
    event.preventDefault();this.openMenu();
  }
  protected menuChanged(open:boolean):void{
    this.stage.isOpen.set(open);
    if(!open)this.confirmAbandon.set(false);
  }
  protected asset(id:string){const w=this.world();return w?this.content.assetUrl(w,id):''}
  protected owned(key?:string){return !key||(this.inventory().items[key]??0)>0}
  private async dispatch(input:WorldActionInput,notify=true){
    if(this.busy()||!this.ready())return false;
    this.busy.set(true);this.error.set('');
    try{
      const result=await (notify?this.actions.dispatch(this.themeId(),input):this.actions.dispatchLocal(this.themeId(),input));
      if(!result.ok){this.error.set('Der Zug konnte nicht gespeichert werden. Bitte erneut versuchen.');return false}
      return true;
    }finally{this.busy.set(false)}
  }
  protected async start(deck:readonly string[]){
    if(await this.dispatch({type:'single_game_start',expected:this.stats().serial,deck})){this.setup.set(false);this.confirmAbandon.set(false)}
  }
  protected async strategyStart(){
    if(await this.dispatch({type:'single_game_strategy_start',expected:this.stats().serial})){
      this.freshStrategy.set(true);this.setup.set(false);this.confirmAbandon.set(false);
    }
  }
  protected strategyCommit=(next:string,notify:boolean,expected:number):Promise<boolean>=>this.dispatch({
    type:'single_game_strategy_checkpoint',serial:this.stats().serial,expected,replay:next
  },notify);
  protected strategyFlush=()=>this.actions.notifyPending(this.themeId());
  protected async raceStart(choice:{vehicle:number;assisted:boolean}){
    if(await this.dispatch({type:'single_game_rally_start',expected:this.stats().serial,vehicle:choice.vehicle,assisted:choice.assisted})){this.setup.set(false);this.confirmAbandon.set(false)}
  }
  protected raceAdvance(batch:readonly RallyInputBatch[]){
    return this.dispatch({type:'single_game_rally_advance',serial:this.stats().serial,expected:stepCount(this.match()?.replay??'','micro_rally'),batch})
  }
  protected move(move:Move){return this.dispatch({type:'single_game_move',serial:this.stats().serial,expected:stepCount(this.match()?.replay??''),move})}
  protected async abandon(){
    if(!this.confirmAbandon()){this.confirmAbandon.set(true);return}
    if(await this.dispatch({type:'single_game_abandon',serial:this.stats().serial,expected:stepCount(this.match()?.replay??'',this.match()?.kind)})){this.confirmAbandon.set(false);this.stage.isOpen.set(false)}
  }
  protected equip(cosmetic:string){return this.dispatch({type:'single_game_equip',cosmetic})}
  protected again(){this.freshStrategy.set(false);this.setup.set(true);this.error.set('')}
}
