import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { StagePause } from '../../episode/stage-pause';
import { pulseHaptic } from '../../../services/haptics';
import {BoardNavigation} from '../assembly/board-navigation';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  untracked,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { ImageSearchConfig, ScenePoint, SearchTarget } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import type { PauseWay } from '../../../ui/game-menu/game-menu.types';
import { QuestionStrip } from '../../../ui/question-strip/question-strip';
import { MainButton } from '../../../ui/main-button/main-button';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { GameSound } from '../../../services/game-sound.service';
import { SceneLayerView } from '../scene-media/scene-layer';
import { hitTarget, motionPosition, translatedTarget } from './image-search.types';
import { clampScenePan, fitScene, isPointerTap, panAtFocalPoint, sceneAspect, scenePercent, sceneScreenPoint, touchRadiusPercent, type SceneSize } from './pointer-geometry';

/** Bezugsseitenverhältnis der Suchfläche — passend zum Rest der App. */
const IMAGE_ASPECT_RATIO = 16 / 9;
/** Wie lange die „Da ist nichts"-Rückmeldung stehen bleibt. */
const MISS_FEEDBACK_MS = 1200;

interface TargetView {
  readonly target: SearchTarget;
  readonly index: number;
  readonly found: boolean;
}

/**
 * Eventtyp `image_search`: ein Suchbild, versteckte Ziele darauf.
 *
 * Ein Tipp neben einem Ziel ist kein Sackgassen-Ende — er zählt als
 * Fehlversuch, das Weitersuchen bleibt möglich. Für die Sterne zählt, ob beim
 * Lösen **kein** Fehlgriff passiert ist (Plan Meilenstein 3, „Entschieden vor
 * dem Bauen" 1+2).
 */
@Component({
  selector: 'qst-image-search',
  imports: [SolvedTransition, QuestionStrip, MainButton, SceneLayerView],
  host: { class: 'episode-stage-fill' },
  templateUrl: './image-search.html',
  styleUrl: './image-search.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageSearch {
  private readonly sound = inject(GameSound);
  private readonly pause=inject(StagePause,{optional:true});
  private stopSound?: () => void;
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish();
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<ImageSearchConfig>();
  readonly context = input.required<EventContext>();
  private readonly area=viewChild<ElementRef<HTMLElement>>('area');

  protected readonly zoom = signal(1);
  protected readonly pan = signal({x:0,y:0});
  protected readonly explore = computed(() => this.config().mode === 'explore');
  protected readonly maxZoom = computed(() => this.config().max_zoom ?? (this.config().mode !== undefined || this.config().image_aspect !== undefined || this.config().targets.some(target=>target.motion!==undefined) ? 4 : 3));
  protected readonly advanced = computed(() => this.maxZoom() > 1 || this.config().mode !== undefined || this.config().targets.some(target=>target.motion!==undefined));
  private readonly intrinsic = signal<{url:string;size:SceneSize|null}|null>(null);
  private readonly failedImage = signal<string|null>(null);
  private readonly viewport = signal<SceneSize>({width:0,height:0});
  protected readonly aspect = computed(() => {
    const actual=this.intrinsic();
    return sceneAspect(actual&&actual.url===this.imageUrl()?actual.size:null,this.config().image_aspect,IMAGE_ASPECT_RATIO);
  });
  protected readonly fitted = computed(()=>fitScene(this.viewport(),this.aspect()));
  protected readonly imageReady = computed(()=>this.intrinsic()?.url===this.imageUrl()&&this.failedImage()!==this.imageUrl());
  protected readonly imageFailed = computed(()=>this.failedImage()===this.imageUrl()||!this.imageUrl());
  protected readonly sharedMenu = this.pause!==null;
  protected readonly activations = signal<Readonly<Record<number, number>>>({});
  protected readonly activated = signal<readonly number[]>([]);
  protected readonly hidden = signal<readonly number[]>([]);
  protected readonly info = signal('');
  protected readonly pulse = signal<{ index:number; count:number } | null>(null);
  private panFrame: number | null = null;
  private panVelocity = {x:0,y:0};
  private lastPanTime = 0;
  private readonly pointers = new Map<number, {x:number;y:number}>();
  private dragged = false;
  private pinchDistance = 0;
  private origin = {x:0,y:0};
  private animationTimers = new Map<number,ReturnType<typeof setTimeout>>();
  private motionFrames = new Map<number,number>();
  private readonly position = signal<Readonly<Record<number,ScenePoint>>>({});
  protected readonly moving = signal<readonly number[]>([]);
  private readonly motionCompleted = signal<readonly number[]>([]);
  protected readonly foundIndexes = signal<readonly number[]>([]);
  protected readonly missCount = signal(0);
  protected readonly missMarker = signal<{ readonly x: number; readonly y: number } | null>(null);

  /** Der Hinweis bleibt bis zum nächsten Treffer, die Marke im Bild nur kurz. */
  private readonly isMissed = signal(false);

  private missMarkerTimeout: ReturnType<typeof setTimeout> | undefined;

  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );

  protected readonly questionText = computed<string>(() => {
    const config = this.config();

    return this.narration.textFor(config.question, config.question_simple);
  });

  protected readonly imageUrl = computed<string>(() =>
    this.content.assetUrl(this.context(), this.config().image),
  );

  protected readonly targetViews = computed<readonly TargetView[]>(() => {
    const found = this.foundIndexes();

    return this.config().targets.map((target: SearchTarget, index: number) => ({
      target: translatedTarget(target,this.targetPosition(index)),
      index,
      found: found.includes(index),
    }));
  });

  protected readonly foundLabel = computed<string>(
    () => `${this.foundIndexes().length} / ${this.requiredFinds()}`,
  );

  /**
   * Wie viele Treffer zum Lösen reichen — `find_count` deckt Aufgaben ab, bei
   * denen mehr gültige Objekte im Bild stecken als verlangt werden (jedes
   * davon zählt, nicht nur eine fest verdrahtete Teilmenge).
   */
  protected readonly requiredFinds = computed<number>(() => {
    const config = this.config();

    return config.find_count ?? (config.find_all ? config.targets.filter(t => t.required !== false).length : 1);
  });

  protected readonly solved = computed<boolean>(
    () => (this.explore() && this.config().find_count === undefined) || this.foundIndexes().length >= this.requiredFinds(),
  );

  protected readonly notice = computed<string | null>(() => {
    if (this.info()) return this.info();
    if (this.explore()) return null;
    if (this.solved()) return null;

    return this.isMissed() ? MISS_NOTICE : null;
  });


  private readonly awaitingPrompt = signal(false);
  private readonly questionNarration = effect(() => {
    const question=this.questionText();
    untracked(()=>{
      if(this.narration.mode()==='listen')this.narration.speak(question,this.questionAudioUrl());
      else this.narration.stop();
      this.awaitingPrompt.set(true);
    });
  });
  private readonly soundAfterQuestion = effect(()=>{
    if(this.awaitingPrompt() && this.narration.spokenLine()===null){
      this.awaitingPrompt.set(false);
      untracked(()=>this.replayPrompt());
    }
  });
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const gamepad=new BoardNavigation(host,true,()=>this.pause?.isOpen()??false).attach();
    inject(DestroyRef).onDestroy(gamepad);
    this.run.trackInteraction({ foundIndexes: this.foundIndexes, missCount: this.missCount, exploredTargets: this.activated, hiddenTargets: this.hidden, motionCompletedTargets:this.motionCompleted });
    const fallbackUp=(event:PointerEvent):void=>this.up(event);
    const fallbackMove=(event:PointerEvent):void=>this.move(event);
    const cancelInput=():void=>{
      const area=this.area()?.nativeElement;
      const owned=[...this.pointers.keys()];
      this.dragged=true;this.pointers.clear();this.pinchDistance=0;this.cancelPan();
      for(const id of owned)if(area?.hasPointerCapture(id)){try{area.releasePointerCapture(id);}catch{/* already released */}}
    };
    const visibility=():void=>{if(document.hidden)cancelInput();};
    effect(()=>{if(this.pause?.isOpen())untracked(cancelInput);});
    window.addEventListener('pointermove',fallbackMove,{passive:false});
    window.addEventListener('pointerup',fallbackUp);
    window.addEventListener('pointercancel',fallbackUp);
    window.addEventListener('blur',cancelInput);
    document.addEventListener('visibilitychange',visibility);
    let resize:ResizeObserver|undefined;
    afterNextRender(() => {
      const area=this.area()?.nativeElement;
      if(area){
        let size={width:area.clientWidth,height:area.clientHeight};
        // The entire natural image is always the default overview, including portrait phones.
        // Zoom is a deliberate player action, never an automatic crop.
        this.viewport.set(size);
        resize=new ResizeObserver(()=>{
          const next={width:area.clientWidth,height:area.clientHeight};
          if(next.width===size.width && next.height===size.height) return;
          cancelInput();
          const pan=this.pan();
          // Browserleisten/Orientierung dürfen die aktuelle Vergrößerung nicht
          // einfach löschen; den Ausschnitt am gleichen Motiv halten.
          const previousFit=fitScene(size,this.aspect()),nextFit=fitScene(next,this.aspect());
          this.applyPan(pan.x*nextFit.width/Math.max(1,previousFit.width),pan.y*nextFit.height/Math.max(1,previousFit.height),area);
          size=next;
          this.viewport.set(next);
        });
        resize.observe(area);
      }
      for (const target of this.config().targets) {
        if (target.sound_asset_id) this.sound.preload(this.url(target.sound_asset_id));
      }
    });
    if(this.pause)effect(cleanup=>{
      const ways:PauseWay[]=[];
      if(this.narration.canSpeak(this.questionText(),this.questionAudioUrl()))ways.push({label:'Anleitung anhören',icon:'sound',run:()=>{if(this.narration.soundOn()){this.narration.markHeard();this.narration.speak(this.questionText(),this.questionAudioUrl());}}});
      if(this.advanced()&&this.imageReady()){
        if(this.zoom()<this.maxZoom())ways.push({label:'Bild vergrößern',icon:'search',run:()=>{const el=this.area()?.nativeElement;if(el)this.changeZoom(1.25,el);}});
        if(this.zoom()>1)ways.push({label:'Bild verkleinern',icon:'search',run:()=>{const el=this.area()?.nativeElement;if(el)this.changeZoom(.8,el);}});
        if(this.zoom()>1)ways.push({label:'Ganzes Bild anzeigen',icon:'replay',run:()=>this.resetView()});
      }
      if(this.explore())ways.push({label:'Neue Entdeckung starten',icon:'replay',run:()=>this.restart()});
      if(this.config().prompt_sound_asset_id)ways.push({label:'Geräusch erneut hören',icon:'sound',run:()=>this.replayPrompt()});
      untracked(()=>this.pause?.ways.update(current=>[...current,...ways]));
      cleanup(()=>this.pause?.ways.update(current=>current.filter(w=>!ways.includes(w))));
    });
    this.destroyRef.onDestroy(() => {resize?.disconnect();cancelInput();window.removeEventListener('pointermove',fallbackMove);window.removeEventListener('pointerup',fallbackUp);window.removeEventListener('pointercancel',fallbackUp);window.removeEventListener('blur',cancelInput);document.removeEventListener('visibilitychange',visibility);clearTimeout(this.missMarkerTimeout); this.cancelPan(); this.cancelMotion(); this.stopSound?.(); this.narration.stop();});
  }

  protected imageLoaded(event:Event,url:string):void {
    const img=event.target as HTMLImageElement;
    if(url!==this.imageUrl())return;
    const previous=this.intrinsic();
    const size=img.naturalWidth>0&&img.naturalHeight>0?{width:img.naturalWidth,height:img.naturalHeight}:null;
    // Some legacy SVGs provide no intrinsic width/height despite loading.
    // They still work with the declared/default aspect, rather than hanging.
    if(previous?.url!==url||previous.size?.width!==size?.width||previous.size?.height!==size?.height)this.resetView();
    this.intrinsic.set({url,size});
    this.failedImage.set(null);
  }
  protected imageError(url:string):void {if(url===this.imageUrl()){this.failedImage.set(url);this.intrinsic.set(null);this.resetView();}}

  /** Nur eine abgeschlossene einzelne Zeigergeste zählt als Tipp; der Browser-
   * Click nach Pinch/Pan/Pen wird nicht zusätzlich ausgewertet. */
  private tapAt(x:number,y:number,area:HTMLElement):void {
    if(this.pause?.isOpen() || (this.solved()&&!this.explore()) || !this.imageReady())return;
    const rect=area.querySelector('.image-search__world')?.getBoundingClientRect();
    if(!rect||!scenePercent(area.getBoundingClientRect(),x,y))return;
    const point=scenePercent(rect,x,y);
    if(!point)return;
    this.registerTap(point.x,point.y,rect.width,rect.height);
  }

  /** Tastatur-Weg: ein Ziel aus der unsichtbaren Liste — Enter zählt als Tipp genau darauf. */
  protected pickTarget(index: number): void {
    if (this.pause?.isOpen() || !this.imageReady() || (this.solved() && !this.explore()) || !this.available(index)) {
      return;
    }

    this.activate(index);
  }

  protected clearMissMarker(): void {
    this.missMarker.set(null);
  }

  protected finish(): void {
    if (!this.solved()) {
      return;
    }

    this.narration.stop();
    this.stopSound?.();
    if (this.explore()) { this.finishStep({kind:'story'}); return; }
    this.finishStep({ kind: 'scored', correctFirstTry: this.missCount() === 0, retries: this.missCount() });
  }

  private registerTap(xPercent: number, yPercent: number, renderedWidth: number, renderedHeight: number): void {
    const visible = this.targetViews().filter(view=>this.available(view.index));
    // Bereits gesammelte Motive verdecken keinen weiteren Treffer. Exploren
    // erlaubt dagegen Wiederholungen, auch für Ton und Animationsobjekte.
    const active = this.explore() ? visible : visible.filter(view=>!view.found);
    const radius = touchRadiusPercent(renderedWidth),ratio=renderedHeight/renderedWidth;
    const hit = hitTarget(active.map(view=>view.target), xPercent, yPercent, ratio, radius);
    if (!hit && !this.explore() && hitTarget(visible.filter(v=>v.found).map(v=>v.target), xPercent, yPercent, ratio, radius)) return;

    if (hit === null) {
      if (!this.explore()) this.registerMiss(xPercent, yPercent);

      return;
    }

    const index = visible.find(view=>view.target===hit)?.index;
    if(index===undefined)return;

    if(this.config().mode==='listen_find' && hit.required===false) this.registerMiss(xPercent,yPercent);
    this.activate(index);
  }

  protected url(id: string): string {return this.content.assetUrl(this.context(), id);}
  protected replayPrompt(): void {
    const sound = this.config().prompt_sound_asset_id;
    if (sound) {this.stopSound?.(); this.stopSound = this.sound.playFile(this.url(sound),true);}
  }
  protected resetView(): void {this.cancelPan();this.zoom.set(1); this.pan.set({x:0,y:0});}
  protected restart():void {this.resetView();this.activated.set([]);this.hidden.set([]);this.foundIndexes.set([]);this.activations.set({});this.motionCompleted.set([]);this.position.set({});this.moving.set([]);this.info.set('');this.pulse.set(null);this.cancelMotion();this.stopSound?.();this.narration.stop();}
  protected changeZoom(multiplier:number, element: HTMLElement, x?: number,y?: number, oldX?:number,oldY?:number): void {
    this.cancelPan();
    const before = this.zoom();
    const after = Math.max(1,Math.min(this.maxZoom(),before*multiplier));
    const rect = element.getBoundingClientRect(), pan = this.pan();
    const centerX=rect.left+rect.width/2,centerY=rect.top+rect.height/2;
    const current={x:(x??centerX)-centerX,y:(y??centerY)-centerY};
    const old={x:(oldX??x??centerX)-centerX,y:(oldY??y??centerY)-centerY};
    const next=panAtFocalPoint(pan,before,after,old,current);
    this.zoom.set(after);
    this.applyPan(next.x,next.y,element);
  }
  protected wheel(event:WheelEvent):void {
    if (!this.advanced()||!this.imageReady()) return;
    event.preventDefault();
    this.changeZoom(event.deltaY < 0 ? 1.15 : 1/1.15,event.currentTarget as HTMLElement,event.clientX,event.clientY);
  }
  protected readonly keyCursor=signal({x:.5,y:.5});
  protected readonly keyCursorVisible=signal(false);
  protected moveKey(event:KeyboardEvent):void{
    if(this.pause?.isOpen()||!this.imageReady()||this.solved()&&!this.explore())return;
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    const el=event.currentTarget as HTMLElement,p=this.pan();
    const arrows:Record<string,readonly [number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(arrows[event.key]){
      event.preventDefault();this.cancelPan();this.keyCursorVisible.set(true);
      const [dx,dy]=arrows[event.key];
      if(event.shiftKey&&this.advanced())this.applyPan(p.x-dx*40,p.y-dy*40,el);
      else this.keyCursor.update(cursor=>({x:Math.min(.99,Math.max(.01,cursor.x+dx*.04)),y:Math.min(.99,Math.max(.01,cursor.y+dy*.04))}));
    }else if((event.key==='+'||event.key==='-')&&this.advanced()){
      event.preventDefault();this.changeZoom(event.key==='+'?1.25:.8,el);
    }else if(event.key==='Enter'||event.key===' '){
      if(event.repeat)return;event.preventDefault();
      const rect=el.querySelector('.image-search__world')?.getBoundingClientRect(),q=this.keyCursor();
      if(rect){const point=sceneScreenPoint(rect,{x:q.x*100,y:q.y*100});this.keyCursorVisible.set(true);this.tapAt(point.x,point.y,el);}
    }
  }
  protected hideKeyCursor():void {this.keyCursorVisible.set(false);}
  protected down(event:PointerEvent):void {
    if(this.pause?.isOpen() || !this.imageReady() || event.button!==0 || this.pointers.has(event.pointerId))return;
    if(this.pointers.size>=2){this.dragged=true;return;}
    const el=event.currentTarget as HTMLElement;
    if(event.pointerType!=='mouse' && event.cancelable)event.preventDefault();
    this.hideKeyCursor();this.cancelPan();
    this.lastPanTime=event.timeStamp;
    try{el.setPointerCapture(event.pointerId);}catch{/* Window fallback releases input. */}
    this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if (this.pointers.size===1){ this.dragged=false;this.origin={x:event.clientX,y:event.clientY};this.pinchDistance=0; }
    if (this.pointers.size===2) {this.dragged=true;this.pinchDistance=this.distance();}
  }
  protected move(event:PointerEvent):void {
    const prev=this.pointers.get(event.pointerId);
    const el=this.area()?.nativeElement;
    if(!prev || !el) return;
    if(event.pointerType!=='mouse' && event.cancelable)event.preventDefault();
    const old=[...this.pointers.values()];
    this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(this.pointers.size===2){
      const distance=this.distance(), points=[...this.pointers.values()];
      if(this.pinchDistance>0 && distance>0) this.changeZoom(distance/this.pinchDistance,el,
        (points[0].x+points[1].x)/2,(points[0].y+points[1].y)/2,(old[0].x+old[1].x)/2,(old[0].y+old[1].y)/2);
      this.pinchDistance=distance;
    } else if(this.pointers.size===1 && (this.dragged || Math.hypot(event.clientX-this.origin.x,event.clientY-this.origin.y)>9)){
      this.dragged=true;
      const p=this.pan();
      const elapsed=Math.max(8,event.timeStamp-this.lastPanTime);
      this.panVelocity={x:(event.clientX-prev.x)/elapsed,y:(event.clientY-prev.y)/elapsed};
      this.applyPan(p.x+event.clientX-prev.x,p.y+event.clientY-prev.y,el);
      this.lastPanTime=event.timeStamp;
    }
  }
  protected up(event:PointerEvent):void {
    if(!this.pointers.has(event.pointerId))return;
    const cancelled=event.type!=='pointerup';
    const wasPinching=this.pointers.size===2 || this.pinchDistance!==0;
    const point={x:event.clientX,y:event.clientY};
    const tap=isPointerTap(this.origin,point,this.dragged||wasPinching,this.pointers.size===1,cancelled);
    this.pointers.delete(event.pointerId);
    if(cancelled)this.dragged=true;
    const area=this.area()?.nativeElement;
    if(this.pointers.size===0) {
      this.pinchDistance=0;
      if(tap&&area)this.tapAt(point.x,point.y,area);
      else if (!cancelled && area && this.dragged && !wasPinching && this.zoom()>1 &&
          event.timeStamp-this.lastPanTime<70) this.glide(area);
    }
  }
  private cancelPan():void {
    if(this.panFrame!==null) cancelAnimationFrame(this.panFrame);
    this.panFrame=null;
    this.panVelocity={x:0,y:0};
  }

  private glide(el:HTMLElement):void {
    if(typeof matchMedia!=='undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let last=performance.now();
    const tick=(now:number):void=>{
      const elapsed=Math.min(32,Math.max(0,now-last)); last=now;
      const p=this.pan(),v=this.panVelocity;
      this.applyPan(p.x+v.x*elapsed,p.y+v.y*elapsed,el);
      const next=this.pan();
      const decay=Math.exp(-elapsed/95);
      this.panVelocity={x:next.x===p.x?0:v.x*decay,y:next.y===p.y?0:v.y*decay};
      if(Math.hypot(this.panVelocity.x,this.panVelocity.y)>.04) this.panFrame=requestAnimationFrame(tick);
      else this.cancelPan();
    };
    this.panFrame=requestAnimationFrame(tick);
  }

  private distance():number {const [a,b]=this.pointers.values();return a && b?Math.hypot(a.x-b.x,a.y-b.y):0;}
  private applyPan(x:number,y:number,el:HTMLElement):void {
    this.pan.set(clampScenePan({x,y},{width:el.clientWidth,height:el.clientHeight},this.aspect(),this.zoom()));
  }
  protected targetPosition(index:number):ScenePoint|undefined {
    const current=this.position()[index];
    if(current) return current;
    const points=this.config().targets[index].motion?.waypoints;
    if(this.motionCompleted().includes(index) && points?.length) return points[points.length-1];
    return undefined;
  }

  protected available(index:number):boolean {
    if(this.hidden().includes(index))return false;
    const target=this.config().targets[index];
    // Ein gänzlich verschwundenes Objekt hat weder Pointer- noch Tastatur-Treffer.
    // Ohne Bewegungspfad behält hide_after das bisherige Verhalten.
    if(target.hide_after && !target.motion && this.animationTimers.has(index))return false;
    if(target.motion?.during==='disabled' && (this.moving().includes(index)||this.animationTimers.has(index)))return false;
    return true;
  }

  private cancelMotion():void {
    for(const frame of this.motionFrames.values()) cancelAnimationFrame(frame);
    for(const timer of this.animationTimers.values()) clearTimeout(timer);
    this.motionFrames.clear();
    this.animationTimers.clear();
  }

  private startMotion(index:number):number {
    const target=this.config().targets[index];
    if(!target.layer || !target.motion || this.motionCompleted().includes(index)||this.moving().includes(index))return 0;
    const {waypoints}=target.motion;
    const duration=waypoints.reduce((sum,point)=>sum+point.duration_ms,0);
    const start=performance.now();
    const reduce=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.moving.update(items=>[...items,index]);
    const tick=(now:number):void=>{
      const elapsed=reduce?duration:Math.min(duration,Math.max(0,now-start));
      const position=motionPosition(target.layer!,waypoints,elapsed);
      this.position.update(positions=>({...positions,[index]:position}));
      if(elapsed>=duration){
        this.motionCompleted.update(items=>[...items,index]);
        this.moving.update(items=>items.filter(i=>i!==index));
        this.motionFrames.delete(index);
      }else this.motionFrames.set(index,requestAnimationFrame(tick));
    };
    tick(start);
    return reduce?0:duration;
  }

  private activate(index:number):void {
    const target=this.config().targets[index];
    if(!this.foundIndexes().includes(index) && target.required !== false) this.markFound(index);
    const count=(this.activations()[index]??0)+1;
    this.activations.update(a=>({...a,[index]:count}));
    pulseHaptic();
    this.pulse.set({index,count});
    if (!this.activated().includes(index)) this.activated.update(items=>[...items,index]);
    this.info.set(target.description ?? target.label);
    this.stopSound?.();
    if(target.description || target.audio_path) this.narration.speak(target.description ?? target.label,target.audio_path ? this.url(target.audio_path):undefined);
    if(target.sound_asset_id) this.stopSound=this.sound.playFile(this.url(target.sound_asset_id),true);
    else if (!target.description && !target.audio_path && target.required !== false) this.sound.play('collect');
    const durationMotion=this.startMotion(index);
    // Während einer laufenden, sichtbaren Bewegung kann erneut gehört werden,
    // ohne den Weg oder die Ausblendzeit springen zu lassen.
    if(target.hide_after && !this.animationTimers.has(index)){
      const duration=Math.max(durationMotion,target.layer?.frames?.reduce((sum,f)=>sum+f.duration_ms,0) ?? 0);
      this.animationTimers.set(index,setTimeout(()=>{this.hidden.update(items=>[...items,index]);this.animationTimers.delete(index);},duration));
    }
  }
  private registerMiss(xPercent: number, yPercent: number): void {
    this.missCount.update((count: number) => count + 1);
    this.missMarker.set({ x: xPercent, y: yPercent });
    this.isMissed.set(true);

    clearTimeout(this.missMarkerTimeout);
    this.missMarkerTimeout = setTimeout(() => this.clearMissMarker(), MISS_FEEDBACK_MS);
  }

  private markFound(index: number): void {
    this.foundIndexes.update((found: readonly number[]) => [...found, index]);
    this.isMissed.set(false);
  }
}
