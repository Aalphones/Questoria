import { bindGamepadFocus } from '../scene-media/gamepad-focus';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { StorybookConfig, StorybookCameraPoint, StorybookPage, StorybookSegment } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { StagePause } from '../../episode/stage-pause';
import { EpisodeRun } from '../../episode/episode-run';
import { PointerInput, swipeAxis } from '../assembly/pointer-input';
import { MusicService } from '../../../services/music.service';
import { cinemaCamera, sceneCameraFrame, multiplaneCamera, layerMotion, storySceneCamera, flightTiming, flightImpact } from './cinema-camera';
import { parallaxPan, crossesCue } from '../scene-media/stage-clock';
import { CinemaImpact } from './cinema-impact';
import { SceneLayerView } from '../scene-media/scene-layer';
import { sampleStageActor, stageOrder, stageCues } from '../scene-media/stage';
import { validStagePage } from './cinematic-stage';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';

function validPoint(point: StorybookCameraPoint | undefined): boolean {
  return !!point && [point.x,point.y,point.zoom].every(Number.isFinite) &&
    point.x>=0&&point.x<=1&&point.y>=0&&point.y<=1&&point.zoom>=1&&point.zoom<=3;
}
export function isStorybookConfig(value: unknown): value is StorybookConfig {
  const book = value as Partial<StorybookConfig> | null;
  return !!book && (book.playback===undefined||book.playback==='interactive'||(book.playback==='cutscene'&&book.presentation==='cinematic'&&book.auto!==false)) && typeof book.title === 'string' && Array.isArray(book.pages) && book.pages.length >= 1 &&
    book.pages.length <= 60 && new Set(book.pages.map(p => p.id)).size === book.pages.length &&
    book.pages.every(p => typeof p.id === 'string' && typeof p.illustration === 'string' &&
      (!p.camera || validPoint(p.camera.start)&&validPoint(p.camera.end)) &&
      (p.duration_ms===undefined || Number.isFinite(p.duration_ms)&&p.duration_ms>=500&&p.duration_ms<=120000) &&
      Array.isArray(p.segments) && p.segments.length > 0 && p.segments.every((s: StorybookSegment) => typeof s.text === 'string') && validStagePage(p,book.presentation==='cinematic'));
}
@Component({
  selector: 'qst-storybook',
  imports: [SceneLayerView,CinemaImpact,ReadAloudButton],
  templateUrl: './storybook.html',
  styleUrl: './storybook.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {class:'episode-stage-fill','(keydown)': 'bookKey($event)'},
})
export class Storybook {
  readonly config = input.required<StorybookConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  protected readonly voice = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly music = inject(MusicService);
  protected readonly menu = inject(StagePause);
  private readonly run = inject(EpisodeRun);
  private readonly end = this.run.bindFinish();
  private readonly destroy = inject(DestroyRef);
  protected readonly pageIndex = signal(0);
  protected readonly cinematic = computed(() => this.config().presentation === 'cinematic');
  protected readonly cutscene = computed(() => this.config().playback === 'cutscene');
  protected readonly shotMs = signal(0);
  protected readonly viewport = signal({width:1,height:1});
  protected readonly imageSize = signal({width:0,height:0});
  protected readonly oldShot=signal<StorybookPage|null>(null);
  protected readonly oldElapsed=signal(0);
  /** Persisted coarse cursor, separate from the animation frame rate. */
  private readonly stageResume=signal(0);
  private initialPage=true;
  protected readonly actors=computed(()=>stageOrder(this.page().stage?.objects??[]));
  protected readonly oldActors=computed(()=>stageOrder(this.oldShot()?.stage?.objects??[]));
  protected readonly actorPose=(actor:Parameters<typeof sampleStageActor>[0],time:number,duration:number,pan:Parameters<typeof sampleStageActor>[4])=>sampleStageActor(actor,time,duration,this.reduced(),pan,this.context().motionCatalog);
  protected readonly oldParallax=signal<Parameters<typeof sampleStageActor>[4]>({x:0,y:0});
  protected readonly motionOf=(layer:Parameters<typeof layerMotion>[0],elapsed:number,reduced=false,pan={x:0,y:0})=>layerMotion(layer,elapsed,reduced,pan,this.context().motionCatalog);
  protected readonly impactOf=flightImpact;
  private cueStops: (()=>void)[]=[];
  private cueTime=-1;
  private clearCues():void {
    for(const stop of this.cueStops)stop();
    this.cueStops=[];
  }
  private resetCues(resume=-1):void {
    this.clearCues();this.cueTime=resume;
    for(const cue of this.page().stage?.cues??[])this.sound.preload(this.url(cue.sound_asset_id));
    for(const layer of this.page().layers??[]){
      for(const id of [layer.flight?.sound_asset_id,layer.flight?.impact?.sound_asset_id]){
        if(id)this.sound.preload(this.url(id));
      }
    }
  }
  private fireCues(next:number):void {
    for(const layer of this.page().layers??[]){
      const timing=flightTiming(layer);
      if(!timing)continue;
      for(const [at,id] of [[timing.start,layer.flight?.sound_asset_id],[timing.arrival,layer.flight?.impact?.sound_asset_id]] as const){
        if(id&&crossesCue(this.cueTime,next,at)&&this.voice.soundOn())this.cueStops.push(this.sound.playFile(this.url(id)));
      }
    }
    for(const cue of stageCues(this.page(),this.cueTime,next)){
      this.stageResume.update(saved=>Math.max(saved,Math.floor(next)));
      if(this.voice.soundOn())this.cueStops.push(this.sound.playFile(this.url(cue.id)));
    }
    this.cueTime=next;
  }
  protected readonly oldSize = signal({width:0,height:0});
  private readonly oldFraction=signal(0);
  protected readonly shotDuration = computed(() => Math.max(
    this.page().duration_ms ?? Math.max(3000, this.page().segments.reduce((time,line)=>time+(line.reading_ms ?? Math.max(1800,line.text.length*52)),0)),
    ...(this.page().layers??[]).map(layer=>flightTiming(layer)?.end??0)));
  protected readonly shotFraction = computed(() => Math.min(1,this.shotMs()/this.shotDuration()));
  protected readonly frame = computed(() => {
    const {width,height}=this.viewport(), image=this.imageSize();
    const camera=storySceneCamera(this.page(),this.reduced());
    return sceneCameraFrame(width,height,image.width||width,image.height||height,!!this.page().stage?.viewport,camera.start,camera.end,this.shotFraction());
  });
  protected readonly pan = computed(() => {
    const {width,height}=this.viewport(), image=this.imageSize();
    const camera=storySceneCamera(this.page(),this.reduced());
    if(this.page().stage?.viewport)return multiplaneCamera(camera.start,camera.end,this.shotFraction(),this.reduced());
    const initial=cinemaCamera(width,height,image.width||width,image.height||height,camera.start);
    const physical=parallaxPan(width,height,initial,this.frame());
    if(!this.page().stage||this.reduced())return physical;
    const t=this.shotFraction(),smooth=t*t*(3-2*t);
    return {x:(camera.end.x-camera.start.x)*smooth,y:(camera.end.y-camera.start.y)*smooth};
  });
  protected readonly bookFrame=computed(()=>{const {width,height}=this.viewport(),image=this.imageSize();return cinemaCamera(width,height,image.width||width,image.height||height);});
  protected readonly oldFrame = computed(() => {
    const {width,height}=this.viewport(), image=this.oldSize();
    const old=this.oldShot(),camera=old?storySceneCamera(old,this.reduced()):undefined;
    return sceneCameraFrame(width,height,image.width||width,image.height||height,!!old?.stage?.viewport,camera?.start,camera?.end,this.oldFraction());
  });
  private shotFrame=0;
  private shotAccumulator=0;
  private hidden=signal(false);
  private readonly sizes=new Map<string,{width:number;height:number}>();
  private awaitingImageUntil=0;
  protected imageLoaded(event:Event, id:string):void {
    const image=event.target as HTMLImageElement;
    if(image.naturalWidth && image.naturalHeight) {
      const size={width:image.naturalWidth,height:image.naturalHeight};this.sizes.set(id,size);
      if(id===this.page().illustration||this.page().stage?.viewport&&id===this.page().stage?.background_asset_id)this.imageSize.set(size);
    }
  }
  private startShotClock():void {
    cancelAnimationFrame(this.shotFrame); let previous=performance.now();this.shotAccumulator=0;
    const tick=(now:number)=>{
      if(this.finished)return;
      if(!this.isPaused()&&!this.turning()&&!document.hidden&&!this.voice.autoplayBlocked()&&(this.imageSize().width>0||now>=this.awaitingImageUntil))
        {
          this.shotAccumulator+=Math.max(0,Math.min(100,now-previous));
          // Existing cinematic shots retain their frame cadence, optional theatre limits visual work to ~30fps.
          if(!this.page().stage||this.shotAccumulator>=1000/30){
            this.shotMs.update(ms=>this.page().stage?Math.min(this.page().duration_ms??0,ms+this.shotAccumulator):ms+this.shotAccumulator);this.shotAccumulator=0;this.fireCues(this.shotMs());
            if(this.page().stage){
              const coarse=Math.floor(Math.min(this.shotMs(),this.page().duration_ms??0)/2000)*2000;
              if(coarse>this.stageResume())this.stageResume.set(coarse);
              if(this.awaitingStart&&this.shotMs()>=(this.segment().at_ms??0))this.playSegment();
            }
          }
        }else this.shotAccumulator=0;
      previous=now;
      if(this.reachedEnd&&!this.swiping&&!this.isPaused()&&!document.hidden&&this.auto()&&this.shotFraction()>=1){this.turn(1);return;}
      this.shotFrame=requestAnimationFrame(tick);
    };
    this.shotFrame=requestAnimationFrame(tick);
  }
  protected readonly segmentIndex = signal(0);
  protected readonly page = computed(() => this.config().pages[this.pageIndex()] ?? this.config().pages[0]);
  protected readonly segment = computed(() => this.page().segments[this.segmentIndex()] ?? this.page().segments[0]);
  protected readonly segmentAudioUrl=computed(()=>this.segment().audio_path?this.url(this.segment().audio_path!):undefined);
  protected readonly auto = signal(true);
  protected readonly paused = signal(false);
  protected readonly isPaused = computed(() => this.paused() || this.menu.isOpen() || (this.cinematic()&&this.hidden()));
  protected readonly textVisible = signal(true);
  protected readonly turning = signal(0);
  protected readonly oldImage = signal('');
  protected readonly layout = computed(() => this.page().layout ?? this.config().layout ?? 'single');
  protected readonly turnDuration = computed(() => this.config().turn_ms ?? 550);
  private readonly running = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  private turnFrame=0;
  protected readonly turnProgress=signal(0);
  protected readonly reduced=signal(false);
  private readonly pageElement=viewChild<ElementRef<HTMLElement>>('bookpage');
  private stopSound?: () => void;
  private stopTurn?: () => void;
  protected readonly dragOffset = signal(0);
  protected readonly fadeInFraction=computed(()=>Math.max(0,2*this.turnProgress()-1));
  protected readonly fadeOutFraction=computed(()=>Math.max(0,1-2*this.turnProgress()));
  protected readonly readFraction = computed(() => (this.pageIndex() + (this.segmentIndex()+1)/this.page().segments.length)/this.config().pages.length);
  private readonly swipeInput=new PointerInput();
  private swiping?:{x:number;y:number;width:number;time:number;locked:boolean};
  private menuWasOpen = false;
  private finished = false;
  private reachedEnd = false;
  private awaitingStart = true;
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const gamepad = bindGamepadFocus(host,()=>this.menu.isOpen());
    inject(DestroyRef).onDestroy(gamepad);
    this.run.trackInteraction({ pageIndex: this.pageIndex, segmentIndex: this.segmentIndex, stageResume: this.stageResume });
    effect(()=>{
      const previous=!this.cutscene()&&this.pageIndex()>0?[{label:'Vorheriges Bild',icon:'previous' as const,run:()=>this.turn(-1)}]:[];
      const film=this.cutscene()?[{label:'Film wiederholen',icon:'replay' as const,run:()=>this.replayFilm()},{label:'Film überspringen',icon:'next' as const,run:()=>this.finish()}]:[];
      const audio=this.voice.autoplayBlocked()||!this.cutscene()?[{label:this.voice.autoplayBlocked()?'Ton starten':this.auto()?'Auto ausschalten':'Auto einschalten',icon:'sound' as const,run:()=>this.autoControl()}]:[];
      this.menu.ways.set([...previous,...(this.voice.soundOn()&&this.voice.canSpeak(this.segment().text,this.segmentAudioUrl())?[{label:'Bildtext noch einmal anhören',icon:'sound' as const,run:()=>this.playSegment()}]:[]),...audio,...film,...(!this.cutscene()&&this.page().stage?[{label:'Szene wiederholen',icon:'previous' as const,run:()=>this.replay()}]:[])]);
    });
    this.destroy.onDestroy(()=>this.menu.ways.set([]));
    afterNextRender(() => {
      // Required input exists only after the parent has supplied the pinned release.
      const pageIndex=Math.max(0,Math.min(this.config().pages.length-1,this.pageIndex()));
      this.pageIndex.set(pageIndex);
      this.segmentIndex.set(Math.max(0,Math.min(this.page().segments.length-1,this.segmentIndex())));
      this.stageResume.set(this.page().stage?Math.min(this.page().duration_ms??0,this.stageResume()):0);
      this.auto.set(this.cutscene() || (this.config().auto ?? true));
      // Read-along text is visible from the start, independently of narration and camera motion.
      this.textVisible.set(this.config().captions ?? true);
      if(this.cinematic()){
        const musicId=this.config().music_asset_id;
        this.music.enterCinematic(musicId ? this.url(musicId) : null,this.config().music_volume ?? .65);
      }
      const element=this.pageElement()?.nativeElement;
      if(element){const measure=()=>this.viewport.set({width:element.clientWidth,height:element.clientHeight});const resize=new ResizeObserver(measure);resize.observe(element);measure();this.destroy.onDestroy(()=>resize.disconnect());}
      this.reduced.set(matchMedia('(prefers-reduced-motion: reduce)').matches);
      const cover = this.config().cover;
      if(!this.cinematic() && cover && this.pageIndex()===0 && this.segmentIndex()===0){
        this.oldImage.set(this.url(cover));
        this.beginTurn(1);
      } else this.startPage(false);
    });
    effect(() => {
      if (!this.running() || this.voice.spokenLine() || this.isPaused() || this.voice.autoplayBlocked()) return;
      untracked(() => this.scheduleSegment());
    });
    effect(() => {
      const open = this.menu.isOpen();
      untracked(() => {
        if (open) { this.menuWasOpen=true; clearTimeout(this.timer); this.voice.pause(); this.clearSwipe(); }
        else if (this.menuWasOpen) {
          this.menuWasOpen=false;
          if (!this.paused() && !this.turning() && !this.finished) {
            if (this.voice.spokenLine()) this.voice.resume();
            else if (this.awaitingStart) this.playSegment();
            else if (!this.reachedEnd) this.scheduleSegment();
            else if (this.auto() && (!this.cinematic() || this.shotFraction()>=1)) this.turn(1);
          }
        }
      });
    });
    effect(()=>{const paused=this.isPaused(); if(this.cinematic())untracked(()=>{this.music.pauseCinematic(paused);if(paused){this.clearCues();if(this.page().stage){this.stopSound?.();this.stopSound=undefined;this.stageResume.set(Math.floor(Math.min(this.shotMs(),this.page().duration_ms??0)));}}});});
    const hide=()=>{
      this.hidden.set(document.hidden);
      if(document.hidden){this.clearSwipe();if(this.cinematic()){clearTimeout(this.timer);this.voice.pause();}}
      else {
        if(this.cinematic()&&!this.isPaused()&&!this.turning()){
          if(this.voice.spokenLine())this.voice.resume();
          else if(!this.reachedEnd)this.scheduleSegment();
        }
        this.resumeDeferred();
      }
    };
    document.addEventListener('visibilitychange',hide);
    this.destroy.onDestroy(()=>{document.removeEventListener('visibilitychange',hide);this.clearSwipe();this.stop();});
  }
  protected url(id: string): string { return this.content.assetUrl(this.context(), id); }
  protected bookKey(event:KeyboardEvent):void {
    if(this.cutscene()||event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||this.menu.isOpen())return;
    if(event.target instanceof Element&&event.target.closest('button,summary,a,input,select,textarea,[contenteditable]'))return;
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();this.turn(event.key==='ArrowLeft'?-1:1);}
  }
  protected swipeStart(event:PointerEvent):void {
    // Vertical reading/scrolling on the text overlay belongs to the browser. Artwork can be swiped.
    if(this.cutscene()||this.turning()||this.menu.isOpen()||this.finished||
        (event.target as Element|null)?.closest('.overlay')||!this.swipeInput.start(event))return;
    const element=event.currentTarget as HTMLElement;
    this.swiping={x:event.clientX,y:event.clientY,width:element.clientWidth,time:performance.now(),locked:false};
  }
  protected swipeMove(event:PointerEvent):void {
    const swipe=this.swiping;
    if(!swipe||!this.swipeInput.owns(event))return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
    if(!swipe.locked){
      const axis=swipeAxis(dx,dy,9);
      if(axis==='vertical'){this.cancelSwipe(event);return;}
      if(axis!=='horizontal')return;
      swipe.locked=true;
    }
    const bounded=this.pageIndex()===0&&dx>0?dx*.28:dx;
    this.dragOffset.set(Math.max(-.25,Math.min(.25,bounded/Math.max(1,swipe.width))));
  }
  protected swipeEnd(event:PointerEvent):void {
    const swipe=this.swiping;
    if(!swipe||!this.swipeInput.owns(event))return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
    const fast=Math.abs(dx)>=24&&Math.abs(dx)/Math.max(1,performance.now()-swipe.time)>.42;
    const intentional=swipeAxis(dx,dy,18)==='horizontal'&&
      (Math.abs(dx)>=Math.min(64,swipe.width*.14)||fast);
    this.clearSwipe();
    if(intentional&&(dx<0||this.pageIndex()>0))this.turn(dx<0?1:-1);
    else this.resumeDeferred();
  }
  protected cancelSwipe(event:PointerEvent):void {
    if(this.swipeInput.owns(event)){this.clearSwipe();this.resumeDeferred();}
  }
  private clearSwipe():void {this.swiping=undefined;this.dragOffset.set(0);this.swipeInput.release();}
  private resumeDeferred():void {
    if(!this.isPaused()&&!this.turning()&&!this.swiping&&this.reachedEnd&&this.auto()&&(!this.cinematic()||this.shotFraction()>=1))this.turn(1);
  }
  protected seek(index: number): void {
    if (this.turning() || this.menu.isOpen() || index < 0 || index >= this.page().segments.length) return;
    this.stopSegment(); this.segmentIndex.set(index); this.paused.set(false); this.reachedEnd=false; this.playSegment();
  }
  protected togglePause(): void {
    if (this.menu.isOpen()) return;
    if (this.paused()) {
      this.paused.set(false);
      if(this.turning())return;
      if (this.running() && this.voice.spokenLine()) this.voice.resume();
      else if (this.reachedEnd && this.auto() && (!this.cinematic() || this.shotFraction()>=1)) this.turn(1);
      else if(this.reachedEnd) return;
      else this.playSegment();
    } else {
      this.paused.set(true); clearTimeout(this.timer); this.voice.pause();
    }
  }
  protected toggleText(): void { this.textVisible.update(v => !v); }
  /** The center button becomes the audio unlock only when playback is blocked. */
  protected autoControl():void { if(this.voice.autoplayBlocked()) { this.voice.unlock(); return; } this.toggleAuto(); }
  protected toggleAuto(): void {
    if(this.cutscene())return;
    this.auto.update(a => !a);
    if (this.auto() && !this.isPaused() && !this.running() && !this.turning()) {
      if (this.reachedEnd) { if(!this.cinematic()||this.shotFraction()>=1)this.turn(1); }
      else this.playSegment();
    }
  }
  protected replay(): void {
    if(this.turning()||this.menu.isOpen())return;
    if(this.cinematic()){this.shotMs.set(0);this.stageResume.set(0);this.resetCues();this.startShotClock();}
    this.seek(0);
  }
  private replayFilm():void {
    if(this.finished||this.menu.isOpen()||this.turning())return;
    if(this.pageIndex()>0)this.turn(-this.pageIndex());
    else this.replay();
  }
  protected turn(direction: number): void {
    if (this.finished || this.menu.isOpen() || this.turning() || (direction < 0 && this.pageIndex() === 0)) return;
    if (this.pageIndex() + direction >= this.config().pages.length) { this.finish(); return; }
    this.clearSwipe();
    if(this.cinematic())this.paused.set(false);
    this.stopSegment();
    this.stopSound?.(); this.stopSound = undefined;
    this.oldImage.set(this.url(this.page().illustration));
    if(this.cinematic()){
      this.oldFraction.set(this.shotFraction());
      this.clearCues();this.oldShot.set(this.page()); this.oldElapsed.set(this.shotMs()); this.oldParallax.set(this.pan()); this.oldSize.set(this.imageSize()); this.imageSize.set({width:0,height:0}); this.shotMs.set(0); this.stageResume.set(0); cancelAnimationFrame(this.shotFrame);
    }
    this.reachedEnd=false; this.awaitingStart=true; this.dragOffset.set(0);
    this.pageIndex.update(i => i + direction); this.segmentIndex.set(0);
    this.imageSize.set(this.sizes.get(this.page().illustration)??{width:0,height:0});
    if(this.cinematic())this.awaitingImageUntil=performance.now()+2000;
    const sound = this.config().turn_sound_asset_id;
    this.stopTurn?.();
    if (sound && this.voice.soundOn()) this.stopTurn = this.sound.playFile(this.url(sound));
    this.beginTurn(direction);
  }
  private beginTurn(direction:number):void {
    cancelAnimationFrame(this.turnFrame);
    this.turnProgress.set(0);
    this.turning.set(direction);
    let elapsed=0,previous=performance.now();
    const transition=this.page().transition??'dissolve';
    const duration=this.cinematic()?(this.reduced()||transition==='cut'?1:this.page().transition_ms??650):(this.reduced()?150:Math.max(1,this.turnDuration()));
    const animate=(time:number)=>{
      if (this.finished) return;
      if (!this.menu.isOpen() && (!this.cinematic() || !this.paused()) && !document.hidden && (!this.cinematic() || this.imageSize().width>0 || time>=this.awaitingImageUntil)) elapsed += Math.max(0,Math.min(50,time-previous));
      previous=time;
      const progress=Math.min(1,elapsed/duration);
      this.turnProgress.set(progress);
      if (progress>=1) { this.turning.set(0); this.startPage(false);return; }
      this.turnFrame=requestAnimationFrame(animate);
    };
    this.turnFrame=requestAnimationFrame(animate);
  }
  protected finish(): void { if (this.finished) return; this.finished=true; this.stop(); this.end({kind: 'story'}); }
  private startPage(reset: boolean): void {
    this.stopTurn?.();this.stopTurn=undefined;
    if (reset) this.segmentIndex.set(0);
    this.reachedEnd=false; this.awaitingStart=true;
    const page = this.page();
    if(this.cinematic()){
      const saved=this.initialPage&&page.stage&&Number.isFinite(this.stageResume())?Math.max(0,Math.min(page.duration_ms??0,this.stageResume())):0;
      this.shotMs.set(saved);this.stageResume.set(saved);this.awaitingImageUntil=performance.now()+2000;this.resetCues(saved>0?saved:-1);this.startShotClock();
    }
    this.initialPage=false;
    if (page.sound_asset_id && this.voice.soundOn() && (!page.stage||this.stageResume()===0)) this.stopSound = this.sound.playFile(this.url(page.sound_asset_id));
    for(const actor of page.stage?.objects??[]){
      for(const id of new Set([actor.sprite,actor.frames?.[0]?.sprite,actor.keys[0]?.sprite]))if(id){const image=new Image();image.src=this.url(id);}
    }
    const next = this.config().pages[this.pageIndex() + 1];
    if (next) { const image = new Image(); image.onload=()=>this.sizes.set(next.illustration,{width:image.naturalWidth,height:image.naturalHeight}); image.src = this.url(next.illustration); }
    if (!this.isPaused()) this.playSegment();
  }
  private segmentGeneration=0;
  protected repeatSegment():void {
    if(this.finished||this.turning()||this.menu.isOpen()||this.hidden()||!this.voice.soundOn())return;
    this.paused.set(false);this.playSegment();
  }
  private playSegment():void {
    const generation=++this.segmentGeneration;
    clearTimeout(this.timer);
    if(this.page().stage&&this.shotMs()<(this.segment().at_ms??0)){this.awaitingStart=true;this.running.set(false);this.reachedEnd=false;return;}
    this.running.set(false); this.reachedEnd=false; this.awaitingStart=false;
    const segment = this.segment();
    if (this.voice.soundOn()) {
      this.running.set(true);
      this.voice.speak(segment.text,segment.audio_path?this.url(segment.audio_path):undefined,event=>{
        if(generation!==this.segmentGeneration||this.finished||segment!==this.segment())return;
        if(event==='ended')this.scheduleSegment(true);else if(event==='error')this.scheduleSegment();
      });
      return;
    }
    this.scheduleSegment();
  }
  private scheduleSegment(spoken=false):void {
    this.running.set(false);
    clearTimeout(this.timer);
    if (this.isPaused() || this.finished) return;
    const segment = this.segment();
    const delay=spoken?300:(segment.reading_ms??Math.max(1800,segment.text.length*52));
    this.timer = setTimeout(() => {
      if (this.segmentIndex() + 1 < this.page().segments.length) {
        this.segmentIndex.update(i => i + 1); this.playSegment();
      } else { this.reachedEnd=true; if (this.auto()&&!this.swiping&&(!this.cinematic()||this.shotFraction()>=1)) this.turn(1); }
    }, delay);
  }
  private stopSegment():void {++this.segmentGeneration;clearTimeout(this.timer); this.running.set(false); this.voice.stop(); }
  private stop(): void { this.clearCues(); this.stopSegment(); cancelAnimationFrame(this.turnFrame); cancelAnimationFrame(this.shotFrame); if(this.cinematic())this.music.leaveCinematic(); this.stopSound?.(); this.stopTurn?.(); }
}
