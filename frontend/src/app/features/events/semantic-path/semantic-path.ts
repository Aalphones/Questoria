import { chainHitOrder, type Point, type Hit } from '../../../models/learning/path-topology';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { DataValue } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { PointerInput } from '../assembly/pointer-input';
import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { questionAudioUrlOf } from '../question-audio';
import { appendChain, chainAdjacent, chainAnswer, chainBoardLayout, chainGoal, ChainNode, ChainState, finishChain, restoreChain, retractChain, SemanticPathConfig, phonemeCanAppend, phonemeEvidence, phonemeHint, phonemeTarget } from './semantic-path.rules';

@Component({selector:'qst-semantic-path',imports:[TaskCard,ReadAloudButton],templateUrl:'./semantic-path.html',styleUrl:'./semantic-path.scss',changeDetection:ChangeDetectionStrategy.OnPush,host:{class:'episode-stage-fill'}})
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
  protected readonly blend=computed(()=>this.config().phoneme_blend);
  protected readonly hinted=signal(false);
  protected readonly slow=signal(false);
  private readonly assisted=signal<DataValue>(false);
  private readonly audioFailed=signal<DataValue>(false);
  private readonly resultHeard=signal<DataValue>(false);
  private readonly resultShowing=signal(false);
  protected readonly sounding=signal<string|null>(null);
  protected readonly nextHint=computed(()=>this.blend()?.phase==='guided'?phonemeTarget(this.c())[this.state().path.length]??null:this.blend()&&this.hinted()?phonemeHint(this.c(),this.state().path):null);
  private clipQueue:{label:string;asset:string;node?:string;result?:boolean}[]=[];
  private clipEpoch=0;
  protected readonly audioPending=signal(false);
  private clipPlaying=false;
  private clipLine:{text:string;audioUrl:string}|null=null;
  protected readonly merged=computed(()=>this.blend()&&this.state().done&&(!this.audioPending()||this.resultShowing())&&this.c().rule.kind==='sequence'?this.labelFor(this.state().found[0]?.id??''):null);
  private stopClips():void{
    ++this.clipEpoch;this.clipQueue=[];this.clipPlaying=false;this.clipLine=null;this.sounding.set(null);
    if(this.blend()){this.narration.stop();this.audioPending.set(false);}
  }
  private enqueue(label:string,asset:string|undefined,node?:string,result=false):void {
    if(!asset||!this.url(asset)||!this.narration.soundOn()){this.audioFailed.set(true);return;}
    if(this.clipQueue.length>=20){this.audioFailed.set(true);return;}
    this.clipQueue.push({label,asset,node,result});this.pump();
  }
  private pump():void {
    if(this.clipPlaying||!this.clipQueue.length||this.pause.isOpen())return;
    const clip=this.clipQueue.shift()!,epoch=this.clipEpoch;
    this.clipLine={text:clip.label,audioUrl:this.url(clip.asset)!};
    this.clipPlaying=true;if(clip.result)this.resultShowing.set(true);this.sounding.set(clip.node??null);this.audioPending.set(true);
    let ended=false;const end=(failed:boolean)=>{if(epoch!==this.clipEpoch||ended)return;ended=true;if(failed)this.audioFailed.set(true);else if(clip.result)this.resultHeard.set(true);this.clipPlaying=false;this.clipLine=null;this.sounding.set(null);this.audioPending.set(this.clipQueue.length>0);this.pump();};
    this.narration.speakRecording(clip.label,this.url(clip.asset)!,this.slow()?.78:1,event=>{if(event!=='started')end(event!=='ended');});
  }
  protected hint():void{this.assisted.set(true);this.hinted.set(true);this.narration.markAssisted();}
  protected replay():void{
    if(!this.blend()||this.pause.isOpen())return;this.stopClips();this.hint();
    const path=this.state().path.length?this.state().path:phonemeTarget(this.c());
    for(const id of path){const node=this.node(id);if(node)this.enqueue(node.label,node.audio_path,id);}
    const rule=this.c().rule;if(rule.kind==='sequence'&&path.length===this.c().max_length&&path.every((id,i)=>this.node(id)?.token===rule.approved[0].variants[0].tokens[i]))this.enqueue(rule.approved[0].label,rule.approved[0].audio_path);
  }
  protected hearInstruction():void{if(!this.blend()||this.pause.isOpen()||!this.narration.soundOn()||!this.narration.canSpeak(this.question(),this.questionAudio()))return;this.stopClips();this.narration.markHeard();if(this.narration.canSpeak('',this.questionAudio()))this.enqueue(this.question(),this.config().question_audio_path);else this.narration.speak(this.question());}
  protected toggleSlow():void{this.slow.update(v=>!v);this.replay();}

  protected readonly board=viewChild<ElementRef<HTMLElement>>('board');
  protected readonly layout=signal<Readonly<Record<string,Point>>>({});
  private readonly boardSize=signal({width:0,height:0});
  protected fuseVector(id:string):Point{const p=this.layout()[id],size=this.boardSize();return p?{x:(50-p.x)*size.width/100,y:-p.y*size.height/100}: {x:0,y:0};}
  protected readonly boardLayout=computed(()=>chainBoardLayout(this.c()));
  protected readonly columns=computed(()=>this.boardLayout().columns);
  protected readonly rows=computed(()=>this.boardLayout().rows);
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
    this.run.trackInteraction({semanticChain:this.saved,phonemeAssisted:this.assisted,phonemeAudioFailed:this.audioFailed,phonemeResultHeard:this.resultHeard});
    learningControls(()=>{if(!this.pointer.active)return false;this.cancel();this.stopClips();return true;});
    afterRenderEffect(()=>{this.board();this.state();untracked(()=>this.updateLayout());});
    effect(()=>{const board=this.board()?.nativeElement;this.observer?.disconnect();if(board&&typeof ResizeObserver!=='undefined'){
      this.observer=new ResizeObserver(()=>this.updateLayout());this.observer.observe(board);}
    });
    effect(()=>{const paused=this.pause.isOpen();untracked(()=>{if(paused)this.cancel();else this.pump();});});
    effect(()=>{const line=this.narration.spokenLine();if(this.clipPlaying&&this.clipLine&&(!line||line.text!==this.clipLine.text||line.audioUrl!==this.clipLine.audioUrl))untracked(()=>{
      ++this.clipEpoch;this.clipQueue=[];this.clipPlaying=false;this.clipLine=null;this.sounding.set(null);this.audioPending.set(false);this.audioFailed.set(true);
    });});
    effect(()=>{if(!this.blend()&&this.audioPending()&&this.narration.spokenLine()===null)untracked(()=>this.audioPending.set(false));});
    const resize=()=>{this.cancel();this.updateLayout();};const view=this.host.ownerDocument.defaultView;
    view?.addEventListener('resize',resize);const blur=()=>{this.cancel();if(!this.state().done)this.stopClips();};view?.addEventListener('blur',blur);const visibility=()=>{if(this.host.ownerDocument.hidden)blur();};this.host.ownerDocument.addEventListener('visibilitychange',visibility);
    inject(DestroyRef).onDestroy(()=>{view?.removeEventListener('resize',resize);view?.removeEventListener('blur',blur);this.host.ownerDocument.removeEventListener('visibilitychange',visibility);this.stopClips();this.observer?.disconnect();this.pointer.release();});
  }
  private node(id:string):ChainNode|undefined{return this.c().nodes.find(n=>n.id===id);}
  protected url(asset:string|undefined):string|null{return asset?this.content.assetUrl(this.context(),asset):null;}
  protected chosen(id:string):boolean{return this.state().path.includes(id);}
  protected order(id:string):string{return this.state().path.map((key,i)=>key===id?String(i+1):'').filter(Boolean).join('·');}
  private write(s:ChainState):void{this.saved.set({path:s.path,found:s.found.map(f=>({id:f.id,path:f.path})),attempts:s.attempts,done:s.done});}
  private append(id:string):void{
    if(this.state().done||this.pause.isOpen()||this.listenMode())return;
    if(!phonemeCanAppend(this.config(),this.state().path,id))return;
    const before=this.state(),path=appendChain(this.c(),before.path,id);
    if(path!==before.path){this.write({...before,path});this.notice.set(null);this.haptic(10);if(this.blend()){const n=this.node(id)!;this.enqueue(n.label,n.audio_path,id);const tokens=path.map(k=>this.node(k)?.token);const chunk=this.blend()?.chunks?.find(ch=>ch.tokens.length===tokens.length&&ch.tokens.every((t,i)=>t===tokens[i]));if(chunk)this.enqueue(path.map(k=>this.node(k)?.label).join(''),chunk.audio_path);if(this.blend()?.phase!=='independent'&&path.length===this.c().max_length){this.completeGuided();}}else this.sound.play('tap');}
  }
  protected tap(id:string,event:MouseEvent):void{if(this.pause.isOpen()||this.state().done)return;if(event.detail>0&&Date.now()<this.suppressClickUntil)return;if(this.listenMode()){this.hearNode(id);return;}this.append(id);}
  protected undo():void{if(this.state().done)return;this.stopClips();this.write({...this.state(),path:retractChain(this.state().path)});this.notice.set(null);}
  protected clear():void{if(this.state().done)return;this.stopClips();this.write({...this.state(),path:[]});this.notice.set(null);}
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
  protected aborted(event:PointerEvent):void{if(this.pointer.owns(event)){this.cancel();this.stopClips();}}
  private cancel():void{if(this.pointer.active)this.suppressClickUntil=Date.now()+350;this.gesture=null;this.pointer.release();}
  private hits():Hit[]{return Array.from(this.board()?.nativeElement.querySelectorAll<HTMLElement>('[data-chain-id]')??[]).map(el=>{
    const {left,top,right,bottom}=el.getBoundingClientRect();return {id:el.dataset['chainId']!,left,top,right,bottom};});}
  private updateLayout():void{
    const board=this.board()?.nativeElement;if(!board)return;const rect=board.getBoundingClientRect();if(!rect.width||!rect.height)return;
    if(this.boardSize().width!==rect.width||this.boardSize().height!==rect.height)this.boardSize.set({width:rect.width,height:rect.height});
    const next=Object.fromEntries(this.hits().map(h=>[h.id,{x:100*(.5*(h.left+h.right)-rect.left)/rect.width,y:100*(.5*(h.top+h.bottom)-rect.top)/rect.height}]));
    if(JSON.stringify(next)!==JSON.stringify(this.layout()))this.layout.set(next);
  }
  private completeGuided():void{
    const result=finishChain(this.c(),this.state());
    if(result.result==='done'){this.write(result.state);this.playBlendResult();}
    else if(result.result==='wrong'){this.notice.set('Versuche einen anderen Weg.');this.haptic(14);}
    // Incorrect practice placement is reversible, never a graded attempt.
  }
  private playBlendResult():void{
    const r=this.c().rule;if(r.kind==='sequence'){const a=r.approved[0];this.enqueue(a.label,a.audio_path,undefined,true);this.haptic(18);this.sound.play('gate_right');}
  }
  protected check():void{
    if(this.pause.isOpen()||this.state().done||this.pointer.active||this.listenMode())return;
    if(this.blend()&&this.blend()?.phase!=='independent'){this.completeGuided();return;}

    const result=finishChain(this.c(),this.state());this.write(result.state);
    if(result.result==='incomplete'){this.notice.set('Verbinde noch weitere Zeichen.');return;}
    if(result.result==='wrong'){this.notice.set('Prüfe deine Kette.');this.haptic(24);this.sound.play('gate_wrong');return;}
    if(result.result==='already'){this.notice.set('Schon gefunden.');return;}
    this.notice.set(null);if(this.blend()){this.playBlendResult();return;}this.haptic(18);this.sound.play('gate_right');
    const rule=this.c().rule;
    const accepted=rule.kind==='sequence'?rule.approved.find(a=>a.id===result.match):undefined;
    const successAudio=accepted?.audio_path??this.config().feedback_correct_audio_path;
    if(successAudio){
      this.audioPending.set(true);
      this.narration.speak(accepted?.label??'Richtig!',this.url(successAudio)??undefined,event=>{if(event!=='started')this.audioPending.set(false);});
      }
  }
  protected labelFor(id:string):string{const r=this.c().rule;return r.kind==='sequence'?r.approved.find(a=>a.id===id)?.label??id:id;}
  protected finish():void{
    const state=this.state();if(!state.done||this.submitted)return;this.submitted=true;this.narration.stop();
    const answer=chainAnswer(this.c(),state);
    const given=state.found.map(f=>f.path.map(id=>this.node(id)?.label??id).join(' ')).join(' · ');
    const rule=this.c().rule;
    const expected=rule.kind==='sequence'?state.found.map(f=>this.labelFor(f.id)).join(' · '):rule.kind==='sum'?`${rule.operator} ${rule.target}`:null;
    const b=this.blend();
    if(b){const eligible=this.resultHeard()===true&&phonemeEvidence(b.phase,this.assisted()===true,this.audioFailed()===true,state.attempts)&&!this.narration.taskHearing().audioFailed;
      const learningEvidence=eligible?[{item:0,question:this.config().question,given,expected,correct:true,retries:state.attempts}]:[];
      this.finishStep(b.phase==='independent'?{kind:'scored',correctFirstTry:eligible?state.attempts===0:true,retries:eligible?state.attempts:0,answer,learningEvidence}:{kind:'story',answer,learningEvidence});return;}
    const outcome={kind:'scored' as const,correctFirstTry:state.attempts===0,retries:state.attempts,answer,
      learningEvidence:[{item:0,question:this.config().question,given,expected,correct:true,retries:state.attempts}]};
    this.finishStep(outcome);
  }
}
