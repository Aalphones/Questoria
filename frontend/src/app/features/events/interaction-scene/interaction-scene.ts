import {MotionPresenter} from '../../../services/motion/motion-presenter';
import { QuestionStrip } from '../../../ui/question-strip/question-strip';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { pulseHaptic } from '../../../services/haptics';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef,
  inject, input, signal, untracked, viewChild } from '@angular/core';
import type { DataValue } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { EpisodeRun } from '../../episode/episode-run';
import { BoardNavigation } from '../assembly/board-navigation';
import { PointerInput, inRect, touchSlop } from '../assembly/pointer-input';
import { railHorizontal,railIntent, scrollRail } from '../assembly/palette-drag';
import { fitInteractionScene, taskFocus } from './scene-layout';
import type { PauseWay } from '../../../ui/game-menu/game-menu.types';
import { StagePause } from '../../episode/stage-pause';
import type { Action, Frame, InteractionConfig, InteractionState, SceneLayer } from './interaction-scene.types';
import { addProgress, available, inZone, percent, requirement, restoreState, solved, deliberateStroke, requiredStrokeCells, isCareStroke, careStrokeStep, careProgressCells } from './interaction-rules';
import { ActionOwnership } from '../scene-media/action-input';

@Component({
  selector: 'qst-interaction-scene',
  imports:[SolvedTransition,MotionPresenter,QuestionStrip],
  templateUrl: './interaction-scene.html',
  styleUrls: ['./interaction-scene.scss','./physical-scene.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill' },
})
export class InteractionScene {
  readonly config = input.required<InteractionConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly pause = inject(StagePause);
  private readonly destroy = inject(DestroyRef);
  private readonly finish = this.run.bindFinish(() => this.context().output);
  private readonly actions = new ActionOwnership();
  private readonly saved = signal<DataValue>(null);
  private readonly mistakes = signal(0);
  protected readonly state = computed(() => restoreState(this.config(), this.saved()));
  protected readonly scene = computed(() => this.config().scenes.find(s => s.id === this.state().scene)!);
  protected readonly tools = computed(() => this.config().tools);
  protected readonly homeTools=computed(()=>this.tools().filter(t=>t.home?.scene===this.scene().id&&t.sprite));
  protected readonly dockTools=computed(()=>this.tools().filter(t=>!this.homeTools().includes(t)));
  protected readonly physicalScene=computed(()=>this.homeTools().length>0);
  protected homeToolStart(id:string):void {
    if(!this.pointer.active&&!this.presentationPaused()&&!this.complete())this.chooseTool(id);
    // Let pointerdown bubble to the persistent stage: capture must not belong to
    // the disappearing home image, which hides while the tool follows the finger.
  }
  protected readonly selected = signal('');
  protected readonly currentTool = computed(() => this.tools().find(t => t.id === this.selected()) ??
    this.tools().find(t=>t.id===this.action()?.tool) ?? this.tools()[0]);
  protected readonly choices = computed(() => this.config().actions.filter(a => available(this.config(), this.state(), a)));
  protected readonly showActionChoices = computed(() => {
    const choices=this.choices(), mode=this.config().mode;
    if(mode==='guided' || choices.length<2)return false;
    if(mode==='free' || this.tools().length>1)return true;
    // Direct disjoint targets need no duplicate selector. Overlapping actions
    // still require an explicit choice, since a single hit cannot distinguish them.
    return choices.some((a,i)=>choices.slice(i+1).some(b=>a.zone.x<b.zone.x+b.zone.width &&
      b.zone.x<a.zone.x+a.zone.width && a.zone.y<b.zone.y+b.zone.height && b.zone.y<a.zone.y+a.zone.height));
  });
  // One direct tap needs neither a separate progress row nor a duplicate title.
  // The actual prompt, gear (read aloud/help) and native keyboard target stay available.
  protected readonly directTap = computed(() => {
    const c=this.config();
    return c.mode!=='free' && !c.scene_choice && c.actions.length===1 && c.actions[0].gesture==='tap' &&
      !c.actions[0].optional && !c.actions[0].repeatable && (c.actions[0].goal??1)===1 &&
      c.tools.length===1 && c.variables.length===0;
  });
  protected readonly chosenAction = signal('');
  protected readonly action = computed(() => this.choices().find(a => a.id === this.chosenAction()) ?? this.choices()[0]);
  protected readonly instructionAvailable = computed(() => {const a=this.action();return !!a && this.narration.canSpeak(a.prompt,this.audio(a.audio_path));});
  protected readonly complete = computed(() => solved(this.config(), this.state()));
  protected readonly hint = signal(false);
  protected readonly notice = signal('');
  protected readonly cursor = signal<{ x: number; y: number } | null>(null);
  protected readonly touching = signal<Action | null>(null);
  protected readonly reaction = signal<{ action: Action; time: number } | null>(null);
  protected readonly time=signal(0);
  private activeTime=0;
  private feedbackSerial=0;
  protected readonly feedback = signal<{ x:number; y:number; label:string; stamp:number; motion?:string } | null>(null);
  protected readonly holdingProgress = computed(() => {
    const action = this.touching();
    return action ? percent(action, this.state()) : 0;
  });
  protected readonly currentTarget = computed(() => {
    const p = this.cursor();
    return p && (this.touching() ?? this.findAction(p.x,p.y));
  });
  private feedbackRemaining=1400;
  private feedbackStamp=0;
  protected readonly presentationPaused=computed(()=>this.pause.isOpen()||this.hidden());
  private readonly hidden=signal(false);
  private dragTool = false;
  private gestureHistory=false;
  private strokeAnchor: {x:number;y:number} | null = null;
  private swallowToolClick=false;
  protected readonly carry=signal<{x:number;y:number}|null>(null);
  protected scrollTools=scrollRail;
  private reactionTimeout = 0;
  protected readonly particles = signal<readonly { id:number;x:number;y:number;effect:string;born:number }[]>([]);
  private lastParticle=0;
  private particleSerial=0;
  protected readonly cells = Array.from({ length: 36 }, (_, i) => i);
  protected readonly visibleLayers = computed(() => this.scene().layers.filter(layer =>
    !layer.when || requirement(this.config(), this.state(), layer.when)));
  protected readonly sceneActions = computed(() => this.config().actions.filter(action => action.scene === this.scene().id));
  protected readonly requiredCount = computed(() => this.config().actions.filter(action => !action.optional).length);
  protected readonly completedCount = computed(() => this.config().actions.filter(action =>
    !action.optional && this.state().completed.includes(action.id)).length);
  protected readonly canUndo = signal(false);
  private readonly history: InteractionState[] = [];
  private readonly pointer = new PointerInput();
  private toolOrigin: {x:number;y:number;id:string;rail:HTMLElement|null;horizontal:boolean;scroll:number;scrolling:boolean} | null = null;
  private gestureTouch=false;
  private touchStart = 0;
  private holdTimer: ReturnType<typeof setInterval> | undefined;
  private stopSound: (() => void) | null = null;
  private lastPrompt = '';
  private readonly feedbackActive = signal(false);
  private finished = false;
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly stageView = viewChild.required<ElementRef<HTMLElement>>('stageView');
  private readonly size=signal({width:1,height:1});
  protected readonly layout=computed(()=>{
    const {width,height}=this.size(), scene=this.scene();
    const zones=this.config().actions.filter(a=>a.scene===scene.id).map(a=>a.zone);
    // Keep every authored task accessible, and camera steady between consecutive steps.
    const union=zones.length ? {x:Math.min(...zones.map(z=>z.x)),y:Math.min(...zones.map(z=>z.y)),
      width:0,height:0} : undefined;
    if(union){union.width=Math.max(...zones.map(z=>z.x+z.width))-union.x;union.height=Math.max(...zones.map(z=>z.y+z.height))-union.y;}
    const focus=this.config().mode==='guided' && union && !this.config().scene_choice
      ? taskFocus(union,scene.layers) : undefined;
    return fitInteractionScene(width,height,this.physicalScene()?undefined:focus,scene.aspect);
  });
  private reduceMotion = false;

  constructor() {
    this.actions.claim('interaction');
    this.destroy.onDestroy(() => this.actions.release('interaction'));
    effect(() => {
      const open = this.pause.isOpen();
      untracked(() => { if (open) this.actions.pause(); else this.actions.resume(); });
    });
    const navigation=new BoardNavigation(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,false,()=>this.pause.isOpen()).attach();
    this.destroy.onDestroy(navigation);
    this.run.trackInteraction({ interactionScene: this.saved, mistakes: this.mistakes });
    effect(cleanup=>{
      const active=this.action(),undo=this.canUndo(),hint=this.hint(),done=this.complete();
      const ways:PauseWay[]=[];
      if(active){
        if(this.narration.canSpeak(active.prompt,this.audio(active.audio_path)))ways.push({label:active.prompt,icon:'sound',run:()=>this.replay()});
        if(active.tool===this.currentTool().id)ways.push({label:'Werkzeug schrittweise anwenden',icon:'move',run:()=>this.alternative(active)});
        ways.push({label:hint?'Zielhinweis ausblenden':'Ziel zeigen',icon:'eye',run:()=>this.hint.update(v=>!v)});
      }
      if(undo)ways.push({label:'Zurücknehmen',icon:'back',run:()=>this.undo()});
      if(!done&&this.config().allow_skip)ways.push({label:'Überspringen',icon:'next',run:()=>this.end(true)});
      this.pause.ways.set(ways);cleanup(()=>this.pause.ways.update(current=>current.filter(w=>!ways.includes(w))));
    });
    effect(cleanup=>{
      const feedback=this.feedback(),paused=this.presentationPaused();
      if(!feedback)return;
      if(feedback.stamp!==this.feedbackStamp){this.feedbackStamp=feedback.stamp;this.feedbackRemaining=1400;}
      if(paused||this.feedbackActive()&&this.narration.spokenLine())return;
      const start=performance.now(),timer=setTimeout(()=>{this.feedback.set(null);this.notice.set('');},this.feedbackRemaining);
      cleanup(()=>{clearTimeout(timer);this.feedbackRemaining=Math.max(0,this.feedbackRemaining-(performance.now()-start));});
    });
    effect(() => {
      const action = this.action();
      if (this.pause.isOpen()) {
        this.stopTouch();
        return;
      }
      if (this.feedbackActive()) {
        if (this.narration.spokenLine()) return;
        this.feedbackActive.set(false);
      }
      if (!action || action.id === this.lastPrompt || this.finished) return;
      this.lastPrompt = action.id;
      if (this.narration.autoSpeaks()) this.narration.speak(action.prompt, this.audio(action.audio_path));
    });
    afterNextRender(() => {
      this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const view=this.stageView().nativeElement;
      const measure=()=>this.size.set({width:view.clientWidth,height:view.clientHeight});
      const observer=new ResizeObserver(measure);observer.observe(view);measure();
      this.destroy.onDestroy(()=>observer.disconnect());
      let frame=0,last=0,previous=0;
      const tick = (now:number) => {
        const delta=previous?Math.min(100,now-previous):0;previous=now;
        if(!this.pause.isOpen()&&!document.hidden){
          this.activeTime+=delta;const wall=this.activeTime;
          if (this.reaction() && wall >= this.reactionTimeout) this.reaction.set(null);
          if (this.particles().some(p=>wall-p.born>650)) this.particles.update(list=>list.filter(p=>wall-p.born<=650));
          if(now-last>=30&&(this.touching()||this.reaction()||this.particles().length||this.visibleLayers().some(layer=>layer.idle))){
            this.time.set(wall); last = now;
          }
        }
        frame = requestAnimationFrame(tick);
      };
      this.time.set(0);
      frame = requestAnimationFrame(tick);
      this.destroy.onDestroy(() => cancelAnimationFrame(frame));
    });
    const interrupt=()=>{this.hidden.set(document.hidden);if(document.hidden)this.stopTouch();};
    interrupt();
    document.addEventListener('visibilitychange',interrupt);
    this.destroy.onDestroy(() => {
      document.removeEventListener('visibilitychange',interrupt);this.stopTouch();
      clearInterval(this.holdTimer);
      this.stopSound?.();
      this.narration.stop();
    });
  }

  protected url(asset: string): string { return this.content.assetUrl(this.context(), asset); }
  protected audio(asset: string | undefined): string | undefined { return asset ? this.url(asset) : undefined; }
  protected replay(): void {
    const action = this.action();
    if (action && this.narration.soundOn() && this.narration.canSpeak(action.prompt,this.audio(action.audio_path))) {this.narration.markHeard();this.narration.speak(action.prompt,this.audio(action.audio_path));}
  }
  protected choose(action: Action): void {
    this.stopTouch();
    this.chosenAction.set(action.id);
    this.notice.set('');
    this.hint.set(false);
  }
  protected select(tool: string,event?:MouseEvent): void {
    if(this.pointer.active)return;
    if(this.swallowToolClick){this.swallowToolClick=false;if(event&&event.detail>0)return;}
    this.chooseTool(tool);
  }
  private chooseTool(tool:string):void {
    this.selected.set(tool);
    const matching = this.choices().find(action => action.tool === tool);
    if (matching) this.chosenAction.set(matching.id);
  }
  protected visit(id: string): void {
    if (!this.config().scene_choice || !this.config().scenes.some(scene => scene.id === id)) return;
    this.stopTouch();
    this.pushHistory();
    this.save({ ...this.state(), scene: id });
  }
  protected progress(action: Action): number { return percent(action, this.state()); }
  protected maskPosition(cell: number): string {
    return `${cell % 6 * 20}% ${Math.floor(cell / 6) * 20}%`;
  }
  protected hasCell(action: Action, cell: number): boolean {
    return this.state().progress[action.id]?.includes(cell) ?? false;
  }
  protected layerSprite(layer: SceneLayer): string {
    return this.layerFrame(layer)?.sprite ?? layer.sprite;
  }
  protected layerPosition(layer: SceneLayer): { x: number; y: number } {
    const attach = layer.attachment;
    if (!attach) return layer;
    const parent = this.visibleLayers().find(other => other.id === attach.layer);
    if (!parent) return layer;
    const anchor = this.layerFrame(parent)?.anchors?.find(point => point.id === attach.anchor);
    if (!anchor) return layer;
    return {
      x: parent.x + parent.width * anchor.x - layer.width / 2 + (attach.offset_x ?? 0),
      y: parent.y + parent.height * anchor.y - layer.height / 2 + (attach.offset_y ?? 0),
    };
  }
  private layerFrame(layer: SceneLayer): Frame | undefined {
    const touching = this.touching();
    const reaction = this.reaction();
    const active = touching?.reaction?.layer === layer.id ? touching.reaction : undefined;
    const finished = reaction?.action.scene === this.scene().id && reaction?.action.reaction?.layer === layer.id ? reaction.action.reaction : undefined;
    const clip = active ?? finished ?? layer.idle;
    if (!clip?.frames.length) return undefined;
    const elapsed = active ? this.time() - this.touchStart : finished && reaction ? this.time() - reaction.time : this.time();
    const index = Math.max(0, Math.floor(elapsed / (clip.frame_ms ?? 140)));
    if (!this.reduceMotion && finished && !active && index >= clip.frames.length && !clip.loop) return undefined;
    return clip.frames[this.reduceMotion ? (finished && !active ? clip.frames.length - 1 : 0) : clip.loop || active || layer.idle === clip ?
      index % clip.frames.length : Math.min(index, clip.frames.length - 1)];
  }
  protected toolStart(event: PointerEvent, id: string): void {
    if (this.pause.isOpen() || this.finished || !this.pointer.start(event)) return;
    if(event.pointerType!=='touch'&&event.cancelable)event.preventDefault();
    this.swallowToolClick=false;
    this.gestureTouch=event.pointerType==='touch';
    const rail=(event.currentTarget as HTMLElement).closest<HTMLElement>('.tool-list'),horizontal=!!rail&&railHorizontal(rail);
    this.toolOrigin={x:event.clientX,y:event.clientY,id,rail,horizontal,scroll:rail?(horizontal?rail.scrollLeft:rail.scrollTop):0,scrolling:false};
    this.dragTool=false;this.gestureHistory=false;
  }
  protected pointerStart(event: PointerEvent): void {
    if (this.pause.isOpen() || !this.pointer.start(event)) return;
    this.gestureTouch=event.pointerType==='touch';
    this.dragTool=false;this.toolOrigin=null;this.gestureHistory=false;
    const point=this.point(event);
    this.cursor.set(point);
    const action=this.findAction(point.x,point.y);
    if (action) this.beginAction(action,point);
    // Moving the selected tool into a zone is equally valid; no penalty for a missed initial touch.
    this.notice.set('');
  }
  private beginAction(action:Action,point:{x:number;y:number}):void {
    this.touching.set(action);this.touchStart=this.activeTime;this.time.set(this.touchStart);
    if(action.gesture==='stroke')this.strokeAnchor=point;
    else this.emitParticle(point,action);
    if(action.gesture==='hold'){
      clearInterval(this.holdTimer);
      this.holdTimer=setInterval(()=>{
        const cursor=this.cursor();
        if(this.pointer.active&&!document.hidden&&!this.pause.isOpen()&&cursor&&
          this.touching()?.id===action.id&&this.nearZone(action,cursor.x,cursor.y))this.apply(action);
      },180);
    }
  }
  protected pointerMove(event: PointerEvent): void {
    if (!this.pointer.owns(event) || this.pause.isOpen()) return;
    if(this.toolOrigin && !this.dragTool) {
      const dx=event.clientX-this.toolOrigin.x,dy=event.clientY-this.toolOrigin.y;
      const origin=this.toolOrigin,intent=origin.scrolling?'scroll':railIntent(dx,dy,origin.horizontal);
      if(!intent)return;
      if(intent==='scroll'){origin.scrolling=true;this.swallowToolClick=true;if(!this.gestureTouch&&origin.rail){if(origin.horizontal)origin.rail.scrollLeft=origin.scroll-dx;else origin.rail.scrollTop=origin.scroll-dy;}return;}
      this.chooseTool(origin.id);this.dragTool=true;this.swallowToolClick=true;
    }
    const samples=event.getCoalescedEvents?.()??[];
    for(const sample of samples.length?[...samples,event]:[event]) {
      if(!this.pointer.owns(event))break;
      const point=this.point(sample);
      const inside=this.visibleContact(sample);
      this.cursor.set(inside?point:null);
      if(this.toolOrigin)this.carry.set(inside?null:{x:sample.clientX,y:sample.clientY});
      const action=this.touching();
      if(!inside){this.strokeAnchor=null;continue;}
      if(!action) {
        const entered=this.findAction(point.x,point.y);
        if(entered && entered.gesture==='hold')this.beginAction(entered,point);
        if(entered && entered.gesture==='stroke')this.beginAction(entered,point);
      } else if(action.gesture==='stroke') {
        if(!this.nearZone(action,point.x,point.y)){this.strokeAnchor=null;continue;}
        const anchor=this.strokeAnchor;
        if(isCareStroke(action)){
          if(!anchor || !this.nearZone(action,anchor.x,anchor.y)){this.strokeAnchor=point;continue;}
          const step=careStrokeStep(action.zone,anchor,point);
          this.strokeAnchor=step.anchor;
          const cells=careProgressCells(this.state(),action,step.units);
          if(cells.length){this.emitParticle(point,action);this.apply(action,cells);}
          continue;
        }
        if(!anchor || !inZone(action.zone,anchor.x,anchor.y,.02)){this.strokeAnchor=point;continue;}
        const swept=deliberateStroke(action.zone,anchor,point,action.mask?.cells ? .9 : 1.4);
        if(swept.length){
          this.strokeAnchor=point;
          const cells=action.mask?.cells?swept.filter(c=>requiredStrokeCells(action).includes(c)&&!this.hasCell(action,c)):swept;
          if(cells.length){this.emitParticle(point,action);this.apply(action,cells);}
        }
      }
    }
  }
  private visibleContact(event:PointerEvent):boolean {
    return inRect(event.clientX,event.clientY,this.stage().nativeElement.getBoundingClientRect())&&
      inRect(event.clientX,event.clientY,this.stageView().nativeElement.getBoundingClientRect());
  }
  private emitParticle(point:{x:number;y:number},action:Action):void {
    const now=this.activeTime;
    if (this.reduceMotion || !action.effect || now-this.lastParticle<45) return;
    this.lastParticle=now;
    this.particles.update(list=>[...list.slice(-12),{id:++this.particleSerial,x:point.x,y:point.y,effect:action.effect!,born:now}]);
  }
  protected careStroke(action: Action): boolean { return isCareStroke(action); }
  protected showSurface(action: Action): boolean {
    return action.gesture === 'stroke' &&
      (!!action.mask || action.effect === 'clean' || action.effect === 'foam' || action.effect === 'water');
  }
  protected careLayerActive(layer: SceneLayer): boolean {
    const action = this.touching() ?? this.reaction()?.action;
    return !!action && isCareStroke(action) && this.surfaceLayer(action)?.id === layer.id;
  }
  protected surfaceLayer(action: Action): SceneLayer | undefined {
    const layers=this.visibleLayers();
    if (action.gesture!=='stroke' || this.config().help!=='on_request' || layers.length!==1 ||
        layers[0].idle || layers[0].attachment) return undefined;
    const layer=layers[0],z=action.zone;
    return z.x>=layer.x && z.y>=layer.y && z.x+z.width<=layer.x+layer.width &&
      z.y+z.height<=layer.y+layer.height ? layer : undefined;
  }
  protected maskBox(action: Action): {x:number;y:number;width:number;height:number} {
    const layer=this.surfaceLayer(action);
    return layer ? {x:(action.zone.x-layer.x)/layer.width,y:(action.zone.y-layer.y)/layer.height,
      width:action.zone.width/layer.width,height:action.zone.height/layer.height} : action.zone;
  }
  protected transientMask(action:Action):boolean {
    return this.state().completed.includes(action.id) && !action.repeatable && !action.mask &&
       ['water','dust','sparkle','feed'].includes(action.effect ?? '');
  }
  protected pointerEnd(event: PointerEvent): void {
    if (!this.pointer.owns(event))return;
    if(this.pause.isOpen()){this.stopTouch();return;}
    this.pointerMove(event);
    if(!this.pointer.owns(event))return; // contact may already have completed the action
    const point=this.point(event),inside=this.visibleContact(event);
    const action=inside?(this.touching()??this.findAction(point.x,point.y)):undefined;
    if(this.toolOrigin&&!this.dragTool){
      const origin=this.toolOrigin;this.stopTouch();
      if(!origin.scrolling){this.chooseTool(origin.id);this.swallowToolClick=true;}
      return;
    }
    if(action&&this.nearZone(action,point.x,point.y)) {
      if(action.gesture==='tap'||action.gesture==='drop')this.apply(action);
      // For a stroke, the release itself never applies progress.
    } else if(!this.toolOrigin&&!action && this.cursor()) {
      if(this.config().scored&&this.choices().some(a=>inZone(a.zone,point.x,point.y)&&a.tool!==this.currentTool().id)) {
        this.mistakes.update(count=>Math.min(20,count+1));
      }
    }
    this.stopTouch();
  }
  protected pointerCancel(event: PointerEvent): void {
    if (this.pointer.owns(event)){this.swallowToolClick=!!this.toolOrigin&&(this.dragTool||this.toolOrigin.scrolling);this.stopTouch();}
  }
  /** Eine gleichwertige Alternative für Tastatur, Schalter und Klick ohne Ziehen. */
  protected alternative(action: Action): void {
    if(this.finished||this.pause.isOpen()||!this.choices().some(a=>a.id===action.id))return;
    if (action.tool !== this.currentTool().id) {
      this.notice.set('Wähle zuerst das passende Werkzeug.');
      return;
    }
    this.apply(action, action.gesture === 'stroke' ? requiredStrokeCells(action).filter(cell => !this.hasCell(action, cell)).slice(0, 6) : []);
  }
  protected undo(): void {
    this.stopTouch();
    const previous = this.history.pop();
    if(previous){this.narration.stop();this.feedbackActive.set(false);this.lastPrompt='';this.save(previous);}
    this.canUndo.set(this.history.length > 0);
    this.reaction.set(null); this.particles.set([]);this.feedback.set(null);
    this.notice.set('Ein Schritt zurück.');
  }
  protected end(skip = false): void {
    if (this.finished || (!skip && !this.complete() && this.config().mode !== 'free') ||
        (skip && !this.config().allow_skip)) return;
    this.finished = true;
    this.stopTouch();
    this.narration.stop();
    const state = this.state();
    const actionIds = this.config().actions.filter(a => state.completed.includes(a.id)).map(a => a.id);
    const details = { action_ids: actionIds, finished_actions: actionIds.length, state_values: state.values,
      solved: this.complete(), skipped: skip };
    if (this.config().scored) {
      const answer = this.config().actions.flatMap((action, index) => state.completed.includes(action.id) ? [index] : []);
      this.finish({ kind: 'scored', details, correctFirstTry: this.mistakes() === 0, retries: this.mistakes(), answer });
    } else {
      this.finish({ kind: 'story', details });
    }
  }
  private point(event: PointerEvent): { x: number; y: number } {
    const r = this.stage().nativeElement.getBoundingClientRect();
    return { x: (event.clientX - r.left) / r.width, y: (event.clientY - r.top) / r.height };
  }
  private nearZone(action:Action,x:number,y:number):boolean {
    if(!this.gestureTouch)return inZone(action.zone,x,y,.025);
    const r=this.stage().nativeElement.getBoundingClientRect(),z=action.zone;
    const sx=touchSlop(r.width),sy=touchSlop(r.height);
    return x>=z.x-sx&&x<=z.x+z.width+sx&&y>=z.y-sy&&y<=z.y+z.height+sy;
  }
  private findAction(x: number, y: number): Action | undefined {
    const candidates=[this.action(),...this.choices()].filter((a):a is Action=>!!a&&a.tool===this.currentTool().id);
    return candidates.find(a=>inZone(a.zone,x,y))??candidates.find(a=>this.nearZone(a,x,y));
  }
  private pushHistory(): void {
    this.history.push(this.state());
    if (this.history.length > 20) this.history.shift();
    this.canUndo.set(true);
  }
  private apply(action: Action, cells: readonly number[] = []): void {
    const prev = this.state();
    const next = addProgress(this.config(), prev, action, cells);
    if (next === prev) return;
    if(!this.pointer.active||!this.gestureHistory){this.pushHistory();this.gestureHistory=this.pointer.active;}
    this.save(next);
    const finished = next.completed.length > prev.completed.length ||
      (action.repeatable && !next.progress[action.id]?.length);
    if (!finished) return;
    // In a guided sequence, the next task's tool is selected deliberately by
    // the authored order, not left blocked on the just-completed hand/tool.
    if (isCareStroke(action) && this.config().mode === 'guided') {
      this.selected.set('');
      this.chosenAction.set('');
      this.hint.set(false);
    }
    const now=this.activeTime;
    const point = this.cursor() ?? { x:action.zone.x + action.zone.width/2, y:action.zone.y + action.zone.height/2 };
    this.time.set(now);
    this.reaction.set({ action, time: now });
    const clip = action.reaction;
    this.reactionTimeout = now + Math.max(850, (clip?.frame_ms ?? 140)*(clip?.frames.length ?? 1));
    this.feedback.set({x:point.x,y:point.y,label:action.label,stamp:++this.feedbackSerial,motion:action.motion_id});
    this.notice.set(action.success ?? '');
    this.stopSound?.();
    if (action.success && this.narration.autoSpeaks() && this.narration.soundOn()) {
      this.feedbackActive.set(true);
      this.narration.speak(action.success, this.audio(action.feedback_asset_id));
    }
    this.stopSound = action.sound_asset_id ? this.sound.playFile(this.url(action.sound_asset_id)) : null;
    if (!action.sound_asset_id) this.sound.play('gate_right');
    pulseHaptic(18);
    // Do not immediately complete a second repeatable action with the same held pointer.
    this.stopTouch();
  }
  private stopTouch(): void {
    clearInterval(this.holdTimer);
    this.pointer.release();
    this.toolOrigin=null;this.carry.set(null);this.gestureHistory=false;
    this.dragTool = false;
    this.strokeAnchor=null;
    this.touching.set(null);
    this.cursor.set(null);
  }
  private save(state: InteractionState): void {
    this.saved.set(state as unknown as DataValue);
  }
}
