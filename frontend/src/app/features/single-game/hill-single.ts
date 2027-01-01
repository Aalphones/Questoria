import { settleGameCheckpoint } from '../../services/game-checkpoint';
import {InputModeService} from '../../services/input-mode.service';
import {ActionPad,padButton} from '../events/action-pad';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, NgZone, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { EventContext } from '../../models/event-runtime.types';
import type { WorldContext } from '../../models/content.types';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { SettingsGlyph } from '../../ui/icon/settings-glyph';
import { closeLocalOptions, localOptionsTrigger, openLocalOptions } from '../../ui/game-menu/local-game-options';
import { StagePause } from '../episode/stage-pause';
import type { WorldActionInput } from '../../models/world-actions.types';
import { ProgressService } from '../../services/progress.service';
import { EMPTY_SINGLE_GAME } from './single-game.types';
import { ContentService } from '../../services/content.service';
import { WorldActions } from '../../services/world-actions';
import { HillClimb } from '../events/hill-climb/hill-climb';
import { hillGarage, hillUpgradesAllowed, upgradeCost, type HillPart } from '../events/hill-climb/hill.rules';
import type { HillSingleGame, SingleGameProgress } from './single-game.types';
import { hillCursor, hillTracks, hillTrackUnlocked } from './hill-single.types';

@Component({
  selector:'qst-hill-single',
  imports:[RouterLink,HillClimb,GameMenu,SettingsGlyph],
  templateUrl:'./hill-single.html',
  styleUrl:'./hill-single.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{'(keydown.escape)':'escapeMenu($event)'},
})
export class HillSingle {
  readonly game=input.required<HillSingleGame>();
  readonly context=input.required<EventContext>();
  readonly world=input<WorldContext|null>(null);
  private readonly progressService=inject(ProgressService);
  protected readonly progress=computed<SingleGameProgress>(()=>this.progressService.worldProgressOf(this.context().world_id).singleGame??EMPTY_SINGLE_GAME);
  readonly title=input.required<string>();
  readonly hasCity=input(false);
  private readonly content=inject(ContentService);
  private readonly actions=inject(WorldActions);
  protected readonly tracks=computed(()=>hillTracks(this.game()));
  protected readonly garage=computed(()=>this.progress().hillGarage??hillGarage(this.game().config),{equal:(a,b)=>a.coins===b.coins&&a.engine===b.engine&&a.tires===b.tires&&a.nitro===b.nitro});
  protected readonly upgrades=computed(()=>{
    const c=this.game().config,g=this.garage();
    return (['engine','tires','nitro'] as const).map((id,i)=>({
      id,icon:['⚙','◉','⚡'][i],label:c.upgrade_labels?.[id]??(c.vehicle_kind==='mount'?{engine:'Kondition',tires:'Hufe',nitro:'Galopp'}:{engine:'Motor',tires:'Reifen',nitro:'Boost'})[id],
      level:g[id],cost:hillUpgradesAllowed(c)?upgradeCost(g,id):null,
    }));
  });
  protected readonly match=computed(()=>this.progress().match);
  protected readonly activeTrack=computed(()=>{
    const m=this.match();return m?.kind==='hill_climb'&&m.phase==='active'?this.tracks().find(t=>t.id===m.track):undefined;
  });
  protected readonly best=computed(()=>this.progress().bestDistanceByTrack??{});
  protected readonly loading=signal(false);
  protected readonly error=signal('');
  protected readonly confirmAbandon=signal(false);
  protected readonly retryable=signal(false);
  protected readonly saving=signal(false);
  protected readonly stage=inject(StagePause);
  protected readonly localOptions=signal(false);
  protected readonly galaxyLink:readonly string[]=['/'];
  private pending:{session:string;finish:boolean}|null=null;
  private sending=false;
  private destroyed=false;
  private readonly inputMode=inject(InputModeService);private readonly host=inject<ElementRef<HTMLElement>>(ElementRef);private readonly zone=inject(NgZone);
  private readonly padGate=new ActionPad();private frame=0;private prevDirection=0;private prevAction=false;
  constructor(){
    effect(()=>{if(!this.activeTrack()){this.stage.isOpen.set(false);this.confirmAbandon.set(false)}});
    const destroy=inject(DestroyRef);afterNextRender(()=>this.zone.runOutsideAngular(()=>this.frame=requestAnimationFrame(this.pollMenu)));
    destroy.onDestroy(()=>{cancelAnimationFrame(this.frame);this.destroyed=true;this.pending=null;});
  }
  private readonly pollMenu=():void=>{
    this.frame=requestAnimationFrame(this.pollMenu);
    const sample=this.padGate.read(this.inputMode.gamepad(),this.inputMode.mode()==='gamepad');
    if(this.activeTrack()||document.hidden||this.loading()){this.padGate.block();this.prevDirection=0;this.prevAction=false;return;}
    const pad=sample.pad;if(!pad){this.prevDirection=0;this.prevAction=false;return;}
    const axisX=pad.axes[0]??0,axisY=pad.axes[1]??0;
    const direction=axisX<-.55||axisY<-.55||padButton(pad,14)||padButton(pad,12)?-1:axisX>.55||axisY>.55||padButton(pad,15)||padButton(pad,13)?1:0;
    const action=padButton(pad,0)||padButton(pad,9);
    const buttons=[...this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.track-selector button:not([disabled])')];
    const focused=buttons.indexOf(document.activeElement as HTMLButtonElement);
    if(direction&&direction!==this.prevDirection&&buttons.length){const next=focused<0?(direction<0?buttons.length-1:0):(focused+direction+buttons.length)%buttons.length;buttons[next].focus({preventScroll:true});buttons[next].scrollIntoView({block:'nearest',inline:'nearest'});}
    if(action&&!this.prevAction&&buttons.length)this.zone.run(()=>{const target=buttons[buttons.indexOf(document.activeElement as HTMLButtonElement)]??buttons.find(b=>b.classList.contains('track'));target?.click();});
    this.prevDirection=direction;this.prevAction=action;
  };
  protected openMenu():void{
    if(!this.activeTrack()||closeLocalOptions(this.host.nativeElement))return;
    this.localOptions.set(!!localOptionsTrigger(this.host.nativeElement));
    this.stage.isOpen.set(true);
  }
  pauseAfterFullscreen():void{if(this.activeTrack()&&!this.stage.isOpen())this.openMenu();}
  prepareGameNavigation(back:boolean):boolean|Promise<boolean>{
    if(!this.activeTrack())return true;
    if(back&&!this.stage.allowBack(()=>this.openMenu()))return false;
    this.stage.isOpen.set(true);
    return settleGameCheckpoint(()=>this.sending||!!this.pending&&!this.retryable(),()=>this.actions.notifyPending(this.context().world_id));
  }
  protected launchOptions():void{openLocalOptions(this.host.nativeElement)}
  protected escapeMenu(event:Event):void{
    if(event.defaultPrevented||!this.activeTrack()||this.stage.isOpen())return;
    event.preventDefault();this.openMenu();
  }
  protected menuChanged(open:boolean):void{
    this.stage.isOpen.set(open);
    if(!open)this.confirmAbandon.set(false);
  }
  protected asset(id:string){return this.content.assetUrl(this.context(),id);}
  protected trackPath(points:readonly {x:number;y:number}[]):string {
    const end=points.at(-1)?.x??1, min=Math.min(...points.map(p=>p.y)), max=Math.max(...points.map(p=>p.y));
    return 'M0 44 '+points.map(p=>'L'+(p.x/end*100).toFixed(2)+' '+(34-(p.y-min)/Math.max(14,max-min)*25).toFixed(2)).join(' ')+' L100 44 Z';
  }
  protected unlocked(id:string){const t=this.tracks().find(t=>t.id===id);return !!t&&hillTrackUnlocked(t,this.best());}
  protected gateName(id:string){return this.tracks().find(t=>t.id===id)?.label??id;}
  protected async upgrade(part:HillPart){
    if(this.loading()||this.activeTrack())return;
    this.loading.set(true);this.error.set('');
    try{if(!await this.dispatch({type:'single_game_hill_upgrade',expected:this.progress().serial,part,expectedLevel:this.garage()[part]}))this.error.set('Fahrzeug konnte nicht verbessert werden.');}
    finally{this.loading.set(false);}
  }
  protected async start(track:string){
    if(this.loading()||this.activeTrack()||!this.unlocked(track))return;
    this.loading.set(true);this.error.set('');this.retryable.set(false);
    try{if(!await this.dispatch({type:'single_game_hill_start',expected:this.progress().serial,track}))this.error.set('Strecke konnte nicht geladen werden.');}
    finally{this.loading.set(false);}
  }
  protected checkpoint(event:{session:string}){if(!this.activeTrack()||this.pending?.finish)return;this.pending={session:event.session,finish:false};void this.pump();}
  protected finish(event:{session:string;distance:number}){
    if(!this.activeTrack())return;this.pending={session:event.session,finish:true};void this.pump();
  }
  protected retrySave(){void this.pump();}
  private async pump():Promise<void>{
    if(this.sending||this.destroyed)return;
    this.sending=true;this.saving.set(true);
    try{
      while(this.pending&&!this.destroyed){
        const p=this.pending,m=this.match();
        if(!m||m.kind!=='hill_climb'||m.phase!=='active'){this.pending=null;return;}
        this.pending=null;
        if(!p.finish&&m.replay===p.session)continue;
        if(p.finish)this.loading.set(true);
        this.error.set('');this.retryable.set(false);
        const result=await this.dispatch({type:p.finish?'single_game_hill_finish':'single_game_hill_checkpoint',serial:this.progress().serial,expected:hillCursor(m.replay),replay:p.session});
        if(!result){
          // A newer coalesced checkpoint supersedes an older one, but never a deliberate finish.
          if(p.finish||!this.pending)this.pending=p;
          this.error.set('Bergfahrt noch nicht gespeichert.');this.retryable.set(true);return;
        }
      }
    }finally{this.sending=false;this.saving.set(false);this.loading.set(false);}
  }
  protected async abandon(){
    if(!this.confirmAbandon()){this.confirmAbandon.set(true);return;}
    if(this.loading()||this.sending)return;
    const m=this.match();if(m?.phase!=='active'||m.kind!=='hill_climb')return;
    this.loading.set(true);
    try{if(await this.dispatch({type:'single_game_abandon',serial:this.progress().serial,expected:hillCursor(m.replay)})){this.pending=null;this.confirmAbandon.set(false);this.stage.isOpen.set(false);this.error.set('');}
      else this.error.set('Abbruch konnte nicht gespeichert werden.');}
    finally{this.loading.set(false);}
  }
  private async dispatch(action:WorldActionInput):Promise<boolean>{
    try{return (await this.actions.dispatch(this.context().world_id,action)).ok;}
    catch{return false;}
  }
}
