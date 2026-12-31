import { chainHitOrder, type Point, type Hit } from '../../../models/learning/path-topology';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { DataValue } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { PointerInput } from '../assembly/pointer-input';
import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { questionAudioUrlOf } from '../question-audio';
import { appendChain, chainAdjacent, chainAnswer, chainGoal, ChainNode, ChainState, finishChain, restoreChain, retractChain, SemanticPathConfig } from './semantic-path.rules';

@Component({selector:'qst-semantic-path',imports:[TaskCard],templateUrl:'./semantic-path.html',styleUrl:'./semantic-path.scss',changeDetection:ChangeDetectionStrategy.OnPush,host:{class:'episode-stage-fill'}})
export class SemanticPath {
  readonly config=input.required<SemanticPathConfig>();
  readonly context=input.required<EventContext>();
  private readonly content=inject(ContentService);
  private readonly narration=inject(NarrationService);
  private readonly sound=inject(GameSound);
  private readonly run=inject(EpisodeRun);
  private readonly pause=inject(StagePause);
  private readonly host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly haptic=learningHaptic();
  private readonly finishStep=this.run.bindFinish(()=>this.context().output);
  private readonly saved=signal<DataValue>(null);
  protected readonly state=computed(()=>restoreChain(this.config().chain,this.saved()));
  protected readonly c=computed(()=>this.config().chain);
  protected readonly goal=computed(()=>chainGoal(this.c()));
  protected readonly question=computed(()=>this.narration.textFor(this.config().question,this.config().question_simple));
  protected readonly questionAudio=computed(()=>questionAudioUrlOf(this.content,this.context(),this.config().question_audio_path));
  protected readonly notice=signal<string|null>(null);
  protected readonly listenMode=signal(false);
  protected readonly spokenEverything=this.narration.spokenEverything;
  protected readonly noticeAudio=computed(()=>this.notice()==='Prüfe deine Kette.'?this.url(this.config().feedback_wrong_audio_path)??undefined:undefined);
  protected toggleListen():void{this.cancel();this.listenMode.update(v=>!v);if(!this.listenMode())this.narration.stop();}
  private hearNode(id:string):void{const n=this.node(id);if(n){this.narration.markAssisted();this.narration.speak(n.label,this.url(n.audio_path)??undefined);}}
  protected readonly audioPending=signal(false);
  private audioTimer:ReturnType<typeof setTimeout>|undefined;
  protected readonly board=viewChild<ElementRef<HTMLElement>>('board');
  protected readonly layout=signal<Readonly<Record<string,Point>>>({});
  protected readonly columns=computed(()=>this.c().topology.kind==='grid'?Math.max(...this.c().nodes.map(n=>n.column??0))+1:Math.min(5,Math.ceil(Math.sqrt(this.c().nodes.length))));
  protected readonly rows=computed(()=>this.c().topology.kind==='grid'?Math.max(...this.c().nodes.map(n=>n.row??0))+1:Math.ceil(this.c().nodes.length/this.columns()));
  protected readonly pathLabels=computed(()=>this.state().path.map(id=>this.node(id)?.label??id));
  protected readonly graphEdges=computed(()=>{const t=this.c().topology;return t.kind==='graph'?t.edges.map(([a,b])=>({a,b,directed:!!t.directed})):t.kind==='grid'?this.c().nodes.flatMap((a,i)=>this.c().nodes.slice(i+1).filter(b=>chainAdjacent(this.c(),a,b)).map(b=>({a:a.id,b:b.id,directed:false}))):[];});
  protected readonly pathEdges=computed(()=>this.state().path.slice(1).map((b,i)=>({a:this.state().path[i],b})));
  protected readonly sum=computed(()=>this.c().rule.kind==='sum'?this.state().path.reduce((n,id)=>n+(this.node(id)?.value??0),0):null);
  private readonly pointer=new PointerInput();
  private gesture:{start:Point;previous:Point;node:string;moved:boolean;hover:string|null}|null=null;
  private suppressClickUntil=0;
  private submitted=false;
  private observer:ResizeObserver|null=null;
  constructor(){
    this.run.trackInteraction({semanticChain:this.saved});
    learningControls(()=>{if(!this.pointer.active)return false;this.cancel();return true;});
    afterRenderEffect(()=>{this.board();this.state();untracked(()=>this.updateLayout());});
    effect(()=>{const board=this.board()?.nativeElement;this.observer?.disconnect();if(board&&typeof ResizeObserver!=='undefined'){
      this.observer=new ResizeObserver(()=>this.updateLayout());this.observer.observe(board);}
    });
    effect(()=>{if(this.pause.isOpen())untracked(()=>this.cancel());});
    effect(()=>{if(this.audioPending()&&this.narration.spokenLine()===null)untracked(()=>this.audioPending.set(false));});
    const resize=()=>{this.cancel();this.updateLayout();};const view=this.host.ownerDocument.defaultView;
    view?.addEventListener('resize',resize);
    inject(DestroyRef).onDestroy(()=>{view?.removeEventListener('resize',resize);this.observer?.disconnect();this.pointer.release();clearTimeout(this.audioTimer);});
  }
  private node(id:string):ChainNode|undefined{return this.c().nodes.find(n=>n.id===id);}
  protected url(asset:string|undefined):string|null{return asset?this.content.assetUrl(this.context(),asset):null;}
  protected chosen(id:string):boolean{return this.state().path.includes(id);}
  protected order(id:string):string{return this.state().path.map((key,i)=>key===id?String(i+1):'').filter(Boolean).join('·');}
  private write(s:ChainState):void{this.saved.set({path:s.path,found:s.found.map(f=>({id:f.id,path:f.path})),attempts:s.attempts,done:s.done});}
  private append(id:string):void{
    if(this.state().done||this.pause.isOpen()||this.listenMode())return;
    const before=this.state(),path=appendChain(this.c(),before.path,id);
    if(path!==before.path){this.write({...before,path});this.notice.set(null);this.haptic(10);this.sound.play('tap');}
  }
  protected tap(id:string,event:MouseEvent):void{if(this.pause.isOpen()||this.state().done)return;if(event.detail>0&&Date.now()<this.suppressClickUntil)return;if(this.listenMode()){this.hearNode(id);return;}this.append(id);}
  protected undo():void{if(this.state().done)return;this.write({...this.state(),path:retractChain(this.state().path)});this.notice.set(null);}
  protected clear():void{if(this.state().done)return;this.write({...this.state(),path:[]});this.notice.set(null);}
  protected down(event:PointerEvent):void{
    if(this.state().done||this.pause.isOpen()||this.listenMode())return;
    const button=(event.target as Element|null)?.closest<HTMLElement>('[data-chain-id]');
    const id=button?.dataset['chainId'];const board=this.board()?.nativeElement;
    if(!id||!board||!this.pointer.start(event,board))return;
    const point={x:event.clientX,y:event.clientY};this.gesture={start:point,previous:point,node:id,moved:false,hover:null};
  }
  protected move(event:PointerEvent):void{
    const g=this.gesture;if(!g||!this.pointer.owns(event))return;
    const samples=[...(event.getCoalescedEvents?.()??[]),event];
    for(const e of samples){
      const point={x:e.clientX,y:e.clientY};
      if(!g.moved){if(Math.hypot(point.x-g.start.x,point.y-g.start.y)<5)continue;
        g.moved=true;if(this.state().path.at(-1)!==g.node)this.append(g.node);g.hover=g.node;}
      const targets=this.hits();
      for(const id of chainHitOrder(g.previous,point,targets)){
        if(id===g.hover)continue;const path=this.state().path;
        if(path.length>1&&id===path.at(-2))this.undo();else if(id!==path.at(-1))this.append(id);
        g.hover=id;
      }
      if(!targets.some(t=>point.x>=t.left&&point.x<=t.right&&point.y>=t.top&&point.y<=t.bottom))g.hover=null;
      g.previous=point;
    }
  }
  protected up(event:PointerEvent):void{if(!this.pointer.owns(event))return;this.move(event);const g=this.gesture;if(g&&!g.moved)this.append(g.node);this.cancel();}
  protected aborted(event:PointerEvent):void{if(this.pointer.owns(event))this.cancel();}
  private cancel():void{if(this.pointer.active)this.suppressClickUntil=Date.now()+350;this.gesture=null;this.pointer.release();}
  private hits():Hit[]{return Array.from(this.board()?.nativeElement.querySelectorAll<HTMLElement>('[data-chain-id]')??[]).map(el=>{
    const {left,top,right,bottom}=el.getBoundingClientRect();return {id:el.dataset['chainId']!,left,top,right,bottom};});}
  private updateLayout():void{
    const board=this.board()?.nativeElement;if(!board)return;const rect=board.getBoundingClientRect();if(!rect.width||!rect.height)return;
    const next=Object.fromEntries(this.hits().map(h=>[h.id,{x:100*(.5*(h.left+h.right)-rect.left)/rect.width,y:100*(.5*(h.top+h.bottom)-rect.top)/rect.height}]));
    if(JSON.stringify(next)!==JSON.stringify(this.layout()))this.layout.set(next);
  }
  protected check():void{
    if(this.pause.isOpen()||this.state().done||this.pointer.active||this.listenMode())return;
    const result=finishChain(this.c(),this.state());this.write(result.state);
    if(result.result==='incomplete'){this.notice.set('Verbinde noch weitere Zeichen.');return;}
    if(result.result==='wrong'){this.notice.set('Prüfe deine Kette.');this.haptic(24);this.sound.play('gate_wrong');if(this.narration.autoSpeaks()&&this.noticeAudio())this.narration.speak('Prüfe deine Kette.',this.noticeAudio());return;}
    if(result.result==='already'){this.notice.set('Schon gefunden.');return;}
    this.notice.set(null);this.haptic(18);this.sound.play('gate_right');
    const rule=this.c().rule;
    const accepted=rule.kind==='sequence'?rule.approved.find(a=>a.id===result.match):undefined;
    const successAudio=accepted?.audio_path??this.config().feedback_correct_audio_path;
    if(successAudio){
      this.audioPending.set(true);clearTimeout(this.audioTimer);
      this.narration.speak(accepted?.label??'Richtig!',this.url(successAudio)??undefined,event=>{if(event!=='started')this.audioPending.set(false);});
      this.audioTimer=setTimeout(()=>this.audioPending.set(false),4000);
    }
  }
  protected labelFor(id:string):string{const r=this.c().rule;return r.kind==='sequence'?r.approved.find(a=>a.id===id)?.label??id:id;}
  protected finish():void{
    const state=this.state();if(!state.done||this.submitted)return;this.submitted=true;this.narration.stop();
    const answer=chainAnswer(this.c(),state);
    const given=state.found.map(f=>f.path.map(id=>this.node(id)?.label??id).join(' ')).join(' · ');
    const rule=this.c().rule;
    const expected=rule.kind==='sequence'?state.found.map(f=>this.labelFor(f.id)).join(' · '):rule.kind==='sum'?`${rule.operator} ${rule.target}`:null;
    const outcome={kind:'scored' as const,correctFirstTry:state.attempts===0,retries:state.attempts,answer,
      learningEvidence:[{item:0,question:this.config().question,given,expected,correct:true,retries:state.attempts}]};
    this.finishStep(outcome);
  }
}
