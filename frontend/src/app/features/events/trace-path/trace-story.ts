import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { GesturePoint } from '../../../models/gesture.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { pulseHaptic } from '../../../services/haptics';
import { StagePause } from '../../episode/stage-pause';
import { EpisodeRun } from '../../episode/episode-run';
import { TaskCard } from '../../../ui/task-card/task-card';
import type { PauseWay } from '../../../ui/game-menu/game-menu.types';
import { questionAudioUrlOf } from '../question-audio';
import { PointerInput } from '../assembly/pointer-input';
import type { TraceConfig } from './trace-path.rules';
import { acknowledgeStoryAudio, addStoryPiece, completedStoryPieces, localStoryPoint, compileStory, drawRows, nextStoryAudio, readTraceStorySave, storyCoverage, storySheetLayout, undoStoryInk, validateStorySave, type StoryAudio, type StoryDrawGlyph, type StoryDrawRow, type TraceStorySave } from './trace-story.rules';

@Component({
  selector:'qst-trace-story',imports:[TaskCard],templateUrl:'./trace-story.html',styleUrl:'./trace-story.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{class:'episode-stage-fill'}
})
export class TraceStory {
  readonly config=input.required<TraceConfig>();
  readonly context=input.required<EventContext>();
  readonly next=output<void>();
  private readonly content=inject(ContentService);
  private readonly narration=inject(NarrationService);
  private readonly sound=inject(GameSound);
  private readonly pause=inject(StagePause);
  private readonly run=inject(EpisodeRun);
  private readonly destroy=inject(DestroyRef);
  private readonly sheet=viewChild.required<ElementRef<HTMLElement>>('sheet');
  private readonly pointer=new PointerInput();
  /** The existing run journal persists only accepted actual ink and acknowledged audio. */
  private readonly raw=signal('');
  protected readonly plan=computed(()=>compileStory(this.config().story!));
  private fresh():TraceStorySave{return {version:1,id:this.config().id,page:0,ink:[],spoken:0,retries:0};}
  protected readonly invalidSave=computed(()=>{
    if(!this.raw())return false;
    try{return !validateStorySave(readTraceStorySave(this.raw()),this.config(),this.plan());}catch{return true;}
  });
  protected readonly state=computed(()=>this.raw()&&!this.invalidSave()?readTraceStorySave(this.raw()):this.fresh());
  protected readonly page=computed(()=>this.plan().pages[this.state().page]);
  private readonly measured=signal({width:320,height:480});
  private queuedMeasure:{width:number;height:number}|null=null;
  protected readonly narrow=computed(()=>Math.max(...drawRows(this.page(),false).map(r=>r.width),1)*44>this.measured().width);
  protected readonly layout=computed(()=>storySheetLayout(this.allRows(),this.measured().width,this.measured().height));
  protected readonly rowsPerSheet=computed(()=>this.layout().perSheet);
  protected readonly allRows=computed(()=>drawRows(this.page(),this.narrow()));
  protected readonly activeIndex=computed(()=>this.state().ink.length);
  protected readonly pageComplete=computed(()=>this.activeIndex()===this.page().end);
  protected readonly shownRows=computed(()=>{
    const rows=this.allRows();
    if(this.pageReady())return rows.slice(Math.max(0,rows.length-this.rowsPerSheet()));
    const i=rows.findIndex(row=>row.first<=this.activeIndex()&&this.activeIndex()<row.end);
    const index=i<0?rows.length-1:i, size=this.rowsPerSheet(), first=Math.floor(index/size)*size;
    return rows.slice(first,first+size);
  });
  protected readonly lineWidth=computed(()=>Math.max(...this.shownRows().map(r=>r.width),1));
  protected readonly rowHeight=computed(()=>Math.min(this.measured().width/this.lineWidth(),this.layout().glyphSize));
  protected readonly celebration=signal<{index:number;serial:number}|null>(null);
  private celebrationSerial=0;
  protected readonly partial=computed(()=>this.state().partial??[]);
  protected readonly percent=computed(()=>Math.round((this.activeIndex()+(this.guidance()?.coverage??0))*100/this.plan().strokes.length));
  protected inkParts(index:number){return completedStoryPieces(this.state(),index);}

  protected readonly trail=signal<readonly GesturePoint[]>([]);
  protected readonly notice=signal<string|null>(null);
  protected readonly hint=signal(false);
  protected readonly questionReady=signal(false);
  protected readonly playing=signal<number|null>(null);
  private readonly manual=signal<number|null>(null);
  protected readonly paperFailed=signal(false);
  private readonly hidden=signal(false);
  private readonly keyboardMode=signal(false);
  protected readonly keyboardPoint=signal<GesturePoint>([.2,.2]);
  private keyDrawing=false;
  private gestureIndex=-1;
  private leftGlyph=false;
  private playbackEpoch=0;
  protected readonly question=computed(()=>this.narration.textFor(this.config().question,undefined));
  protected readonly questionAudio=computed(()=>questionAudioUrlOf(this.content,this.context(),this.config().question_audio_path));
  protected readonly paper=computed(()=>this.content.assetUrl(this.context(),this.config().story!.paper));
  protected readonly pending=computed(()=>nextStoryAudio(this.plan(),this.state()));
  protected readonly pageReady=computed(()=>!this.invalidSave()&&this.pageComplete()&&!this.pending()&&this.playing()===null);
  protected readonly solved=computed(()=>this.pageReady()&&this.manual()===null&&this.state().page===this.plan().pages.length-1);
  protected readonly result=computed(()=>this.pageReady()&&this.page().result?this.content.assetUrl(this.context(),this.page().result!):null);
  protected readonly replayAvailable=computed(()=>this.state().spoken>0&&this.narration.soundOn()&&this.playing()===null&&this.manual()===null&&!this.narration.spokenLine()&&!this.pending());
  protected readonly undoAvailable=computed(()=>undoStoryInk(this.plan(),this.state())!==this.state());
  protected readonly guidance=computed(()=>{
    const stroke=this.plan().strokes[this.activeIndex()];
    return !stroke?null:storyCoverage(this.config(),stroke,[...this.partial(),...(this.trail().length>1?[this.trail()]:[])]);
  });

  constructor(){
    this.run.trackInteraction({traceStory:this.raw});
    const visibility=()=>{this.hidden.set(document.hidden);if(document.hidden)this.cancelDrawing();};
    document.addEventListener('visibilitychange',visibility);
    visibility();
    effect(()=>{const paused=this.pause.isOpen()||this.hidden();untracked(()=>{this.narration.setPaused('trace-story',paused);if(paused)this.cancelDrawing();});});
    afterNextRender(()=>{
      const sheet=this.sheet().nativeElement;
      const measure=(width:number,height:number)=>{
        if(width<=0||height<=0)return;
        const next={width:Math.floor(width),height:Math.floor(height)};
        if(this.pointer.active||this.keyDrawing){this.queuedMeasure=next;return;}
        const old=this.measured();if(next.width!==old.width||next.height!==old.height)this.measured.set(next);
      };
      const observer=new ResizeObserver(entries=>{const r=entries[0]?.contentRect;if(r)measure(r.width,r.height);});observer.observe(sheet);
      const style=getComputedStyle(sheet);measure(sheet.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight),sheet.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom));
      this.destroy.onDestroy(()=>observer.disconnect());
    });
    // Do not interrupt the instruction or an in-progress word. If another explicit
    // narration action replaces our line, retry only this unacknowledged word later.
    effect(()=>{
      const pending=this.pending(),playing=this.playing(),line=this.narration.spokenLine(),ready=this.questionReady();
      const paused=this.pause.isOpen()||this.hidden(),enabled=this.narration.soundOn();
      if(this.invalidSave()||paused||!ready)return;
      if(this.manual()!==null){
        const item=this.plan().audio[this.manual()!],url=item&&this.content.assetUrl(this.context(),item.path);
        if(!line||line.text!==item?.text||line.audioUrl!==url||!enabled)untracked(()=>{this.manual.set(null);this.playbackEpoch++;});
        return;
      }
      if(playing!==null){
        const item=this.plan().audio[playing],url=item&&this.content.assetUrl(this.context(),item.path);
        if(!line||line.text!==item?.text||line.audioUrl!==url||!enabled){
          untracked(()=>{this.playbackEpoch++;this.playing.set(null);});
        }
        return;
      }
      if(!pending||line)return;
      untracked(()=>this.playAutomatic(pending));
    });
    // Use the common world settings gear; no second web-style toolbar or gear.
    effect(cleanup=>{
      const ways:PauseWay[]=[];
      if(!this.pageComplete()&&!this.invalidSave()){
        ways.push({label:'Strich neu beginnen',icon:'replay',run:()=>this.restartStroke()});
        if(this.undoAvailable())ways.push({label:'Strich rückgängig',icon:'back',run:()=>this.undo()});
        ways.push({label:'Start zeigen',icon:'eye',run:()=>this.showHint()});
      }
      if(this.replayAvailable())this.replayItems().forEach((item,index)=>ways.push({label:item.text+' anhören',icon:'sound',run:()=>this.replay(index)}));
      untracked(()=>this.pause.ways.update(current=>[...current,...ways]));
      cleanup(()=>this.pause.ways.update(current=>current.filter(w=>!ways.includes(w))));
    });
    this.destroy.onDestroy(()=>{document.removeEventListener('visibilitychange',visibility);this.cancelDrawing();this.playbackEpoch++;this.narration.setPaused('trace-story',false);this.narration.stop();});
  }
  private update(next:TraceStorySave):void{this.raw.set(JSON.stringify(next));}
  protected resetInvalid():void{this.update(this.fresh());this.notice.set(null);}
  private playAutomatic(item:StoryAudio):void{
    const index=this.state().spoken,epoch=++this.playbackEpoch,url=this.content.assetUrl(this.context(),item.path);
    this.playing.set(index);
    const finish=(failed:boolean)=>{
      if(epoch!==this.playbackEpoch||this.destroy.destroyed)return;
      this.playing.set(null);
      const state=this.state(),next=acknowledgeStoryAudio(this.plan(),state,index);if(next!==state)this.update(next);
      if(failed&&this.narration.soundOn())this.notice.set('Das Wort konnte nicht abgespielt werden. Du kannst es erneut anhören.');
    };
    if(!this.narration.soundOn()){finish(false);return;}
    if(!url){finish(true);return;}
    this.narration.speakRecording(item.text,url,1,event=>{if(event==='ended'||event==='error'||event==='blocked')finish(event!=='ended');});
  }
  protected readonly manualPlaying=computed(()=>this.manual()!==null);
  protected readonly replayItems=computed(()=>this.plan().audio.slice(0,this.state().spoken));
  protected replay(index:number):void{
    if(!this.replayAvailable()||index<0||index>=this.state().spoken)return;
    const item=this.plan().audio[index],url=this.content.assetUrl(this.context(),item.path);
    if(!url||!this.narration.soundOn())return;
    const epoch=++this.playbackEpoch;this.manual.set(index);
    this.narration.speakRecording(item.text,url,1,event=>{if(epoch===this.playbackEpoch&&event!=='started'){this.manual.set(null);if(event!=='ended')this.notice.set('Die Aufnahme ist gerade nicht verfügbar.');}});
  }
  protected activeGlyph(row:StoryDrawRow):StoryDrawGlyph|undefined{return row.glyphs.find(g=>g.strokes.some(s=>s.index===this.activeIndex()));}
  protected svg(p:readonly GesturePoint[]):string{return p.map(v=>v[0]*100+','+v[1]*100).join(' ');}
  protected isKeyboard():boolean{return this.keyboardMode();}
  private localPoint(event:PointerEvent,svg:SVGSVGElement,glyph:StoryDrawGlyph):GesturePoint|null{
    const matrix=svg.getScreenCTM();if(!matrix)return null;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    return localStoryPoint(p.x,p.y,glyph.x);
  }
  protected begin(e:PointerEvent,row:StoryDrawRow):void{
    if(this.invalidSave()||this.pageComplete()||this.pause.isOpen()||!this.activeGlyph(row))return;
    const glyph=this.activeGlyph(row)!;
    const p=this.localPoint(e,e.currentTarget as SVGSVGElement,glyph);
    if(!p||!this.pointer.start(e))return;
    e.preventDefault();this.keyboardMode.set(false);this.keyDrawing=false;this.gestureIndex=this.activeIndex();this.leftGlyph=false;this.trail.set([p]);this.notice.set(null);
  }
  protected move(e:PointerEvent,row:StoryDrawRow):void{
    if(!this.pointer.owns(e)||this.pause.isOpen()||this.gestureIndex!==this.activeIndex()||this.leftGlyph)return;
    const glyph=this.activeGlyph(row);if(!glyph){this.cancelDrawing();return;}
    const samples=e.getCoalescedEvents?.()??[];
    for(const sample of samples.length?[...samples,e]:[e]){
      const p=this.localPoint(sample,e.currentTarget as SVGSVGElement,glyph);
      if(!p){this.leftGlyph=true;break;}
      this.extend(p);
    }
  }
  private extend(p:GesturePoint):void{
    const points=this.trail(),last=points.at(-1);
    if(last&&Math.hypot(last[0]-p[0],last[1]-p[1])<.003)return;
    const next=[...points,p];this.trail.set(next.length>500?next.filter((_,i)=>i%2===0||i===next.length-1):next);
  }
  protected end(e:PointerEvent,row:StoryDrawRow):void{
    if(!this.pointer.owns(e))return;
    this.move(e,row);
    if(!this.pointer.owns(e))return;
    this.pointer.release();this.evaluate();this.applyMeasure();
  }
  protected cancel(e:PointerEvent):void{if(this.pointer.owns(e))this.cancelDrawing();}
  private applyMeasure():void{if(this.queuedMeasure){this.measured.set(this.queuedMeasure);this.queuedMeasure=null;}}
  protected cancelDrawing():void{this.pointer.release();this.gestureIndex=-1;this.keyDrawing=false;this.trail.set([]);this.applyMeasure();}
  protected blurDrawing():void{if(this.keyDrawing)this.cancelDrawing();}
  protected restartStroke():void{const {partial,...state}=this.state();if(partial)this.update(state);this.cancelDrawing();this.notice.set(null);}
  private evaluate():void{
    const stroke=this.plan().strokes[this.activeIndex()],ink=this.trail(),state=this.state();
    this.trail.set([]);this.gestureIndex=-1;
    if(!stroke||this.invalidSave()||this.pageComplete()||this.pause.isOpen()||ink.length<2)return;
    const updated=addStoryPiece(this.config(),this.plan(),state,ink);
    if(updated===state){
      // A missed stroke never deletes previously accepted ink. A simple hint
      // sits inside the parchment, without resizing the active drawing row.
      this.update({...state,retries:Math.min(999,state.retries+1)});this.notice.set('Fahre an der markierten Stelle weiter.');this.hint.set(true);return;
    }
    const completed=updated.ink.length>state.ink.length;
    this.update(updated);this.hint.set(false);this.notice.set(null);pulseHaptic(completed?20:8);
    if(!completed)return;
    const glyph=this.page().lines.flatMap(line=>line.words.flatMap(word=>word.glyphs)).find(g=>g.strokes.at(-1)?.index===stroke.index);
    if(glyph)this.celebration.set({index:stroke.index,serial:++this.celebrationSerial});
    const next=this.plan().strokes[this.activeIndex()];if(next)this.keyboardPoint.set(next.points[0]);
    // No collect sound over a word recording; the ink and haptic are immediate.
    if(!this.pending()&&this.playing()===null&&!this.narration.spokenLine())this.sound.play('collect');
  }
  protected key(e:KeyboardEvent,row:StoryDrawRow):void{
    if(e.target!==e.currentTarget||this.pause.isOpen()||this.pointer.active||!this.activeGlyph(row)||this.invalidSave())return;
    if(e.key==='Escape'){this.cancelDrawing();return;}
    const delta:Record<string,GesturePoint>={ArrowLeft:[-.025,0],ArrowRight:[.025,0],ArrowUp:[0,-.025],ArrowDown:[0,.025]};
    const d=delta[e.key];if(!d)return;e.preventDefault();this.keyboardMode.set(true);
    if(!this.keyDrawing&&e.shiftKey){this.keyDrawing=true;this.trail.set([this.keyboardPoint()]);}
    const p=this.keyboardPoint(),next:GesturePoint=[Math.max(0,Math.min(1,p[0]+d[0])),Math.max(0,Math.min(1,p[1]+d[1]))];this.keyboardPoint.set(next);
    if(this.keyDrawing&&e.shiftKey)this.extend(next);
  }
  protected keyUp(e:KeyboardEvent):void{if(e.key==='Shift'&&this.keyDrawing){this.keyDrawing=false;this.evaluate();this.applyMeasure();}}
  protected undo():void{const state=this.state(),next=undoStoryInk(this.plan(),state);this.cancelDrawing();if(next!==state)this.update(next);}
  protected showHint():void{this.hint.set(true);this.cancelDrawing();}
  protected nextPage():void{
    if(!this.pageReady()||this.solved()||this.manual()!==null)return;
    this.update({...this.state(),page:this.state().page+1});this.notice.set(null);this.cancelDrawing();
  }
  protected done():void{if(this.solved()&&this.manual()===null)this.next.emit();}
}
