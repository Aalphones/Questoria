import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  afterNextRender,
  viewChild,
} from '@angular/core';

import { DialogConfig, DialogueLine } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { bindGamepadFocus } from '../scene-media/gamepad-focus';
import { StagePause } from '../../episode/stage-pause';
import { Icon } from '../../../ui/icon/icon';
import { SceneLayerView } from '../scene-media/scene-layer';
import {sceneDecorActors,sampleStageActor} from '../storybook/cinematic-stage';
import {multiplaneCamera} from '../storybook/cinema-camera';
import { dialogSceneFrame,dialogActors,dialogActorPose,type DialogSceneSize } from './dialog-scene';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { EpisodeRun } from '../../episode/episode-run';
import { autoAdvanceDelay, VoiceStatus } from './dialog-playback';

/**
 * Eventtyp `dialog`: eine Zeile nach der anderen, Figuren auf der gemeinsamen
 * 2.5D-Szenenbühne. Nur Dialogfortschritt und Sprache gehören in diesen Wrapper.
 *
 * Eine Event-Komponente wie jede andere: Sie bekommt ihre Konfiguration, spielt
 * sie und meldet über `EpisodeRun.finish()` Vollzug. Sie lädt nichts nach,
 * kennt keine Route und schreibt keinen Fortschritt.
 */
@Component({
  selector: 'qst-dialog',
  imports: [SceneLayerView, Icon, ReadAloudButton],
  templateUrl: './dialog.html',
  styleUrl: './dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill', '(window:keydown)': 'onKey($event)' },
})
export class Dialog {
  private readonly document = inject(DOCUMENT);
  private readonly content = inject(ContentService);
  protected readonly narration = inject(NarrationService);
  protected readonly spokenEverything = this.narration.spokenEverything;
  private readonly menu = inject(StagePause);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<DialogConfig>();
  readonly context = input.required<EventContext>();

  private readonly lineIndex = signal(0);
  readonly sceneBackground=input<string|null>(null);
  private readonly scene=viewChild<ElementRef<HTMLElement>>('stage');
  private readonly sceneSize=signal<DialogSceneSize>({width:0,height:0});
  private readonly natural=signal<{url:string;size:DialogSceneSize}|null>(null);
  protected readonly multiplan=computed(()=>this.config().scene?.viewport===true);
  protected readonly frame=computed(()=>{
    const source=this.natural(),url=this.sceneBackground();
    return dialogSceneFrame(this.sceneSize(),source?.url===url?source.size:null,this.multiplan());
  });
  private readonly reduced=signal(typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  private readonly sceneClock=signal(0);
  private readonly sceneryClock=signal(0);
  private readonly sceneryActors=computed(()=>sceneDecorActors(this.config().scene?.layers??[]).map(l=>({...l,depth:l.depth??.5})));
  protected readonly sceneryViews=computed(()=>{
    const scene=this.config().scene,time=this.sceneryClock(),camera=scene?.camera?multiplaneCamera(scene.camera.start,scene.camera.end,Math.min(1,time/(scene.duration_ms??6000)),this.reduced()):{x:0,y:0,zoom:1,multiplan:true as const};
    return this.sceneryActors().map(actor=>({actor,pose:sampleStageActor(actor,time,Math.max(1,time),this.reduced(),camera,this.context().motionCatalog)}));
  });
  private initialScenery=true;
  private readonly restoreScenery=effect(()=>{
    const scene=this.config().scene;
    if(!this.initialScenery)return;
    this.initialScenery=false;
    if(scene?.camera)untracked(()=>this.sceneryClock.set(this.lineIndex()/Math.max(1,this.config().lines.length)*(scene.duration_ms??6000)));
  });
  private readonly actors=computed(()=>dialogActors(this.config(),this.lineIndex(),this.frame(),this.sceneSize().height,this.isSpeaking(),this.reduced()));
  protected readonly actorViews=computed(()=>this.actors().map(actor=>({actor,pose:dialogActorPose(actor,this.sceneClock(),this.reduced(),this.context().motionCatalog)})));
  protected imageLoaded(event:Event,url:string):void {
    const img=event.target as HTMLImageElement;
    if(url===this.sceneBackground()&&img.naturalWidth>0&&img.naturalHeight>0)this.natural.set({url,size:{width:img.naturalWidth,height:img.naturalHeight}});
  }
  protected imageFailed(url:string):void {
    if(url===this.sceneBackground())this.natural.set(null);
  }
  private readonly resetClock=effect(()=>{this.lineIndex();this.sceneClock.set(0);});
  private readonly animateScene=effect(cleanup=>{
    this.lineIndex();
    const paused=this.isPaused(),speaking=this.isSpeaking(),reduced=this.reduced(),scene=this.config().scene;
    const loops=this.sceneryActors().some(l=>!!l.motion_id||!!l.frames?.length);
    const sceneryActive=()=>loops||!!scene?.camera&&this.sceneryClock()<(scene.duration_ms??6000);
    if(paused||reduced||!speaking&&untracked(this.sceneClock)>=260&&!untracked(sceneryActive))return;
    let previous=performance.now(),raf=0;
    const tick=(now:number):void=>{
      const delta=Math.max(0,Math.min(100,now-previous));
      if(delta<30){raf=requestAnimationFrame(tick);return;}
      previous=now;
      this.sceneClock.update(t=>Math.min(86400000,t+delta));
      if(sceneryActive())this.sceneryClock.update(t=>Math.min(86400000,t+delta));
      if(speaking||this.sceneClock()<260||sceneryActive())raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);cleanup(()=>cancelAnimationFrame(raf));
  });
  // Player-owned preference for every dialog. Legacy author flags cannot disable it.
  protected readonly auto = signal(true);
  protected readonly paused = signal(false);
  private readonly hidden = signal(this.document.hidden);
  protected readonly isPaused = computed(() => this.paused() || this.menu.isOpen() || this.hidden());
  private readonly voiceStatus = signal<VoiceStatus>('idle');
  private waitingToStart = false;
  private generation = 0;
  private finished = false;
  private readonly prefetched = new Set<string>();

  constructor() {
    const detach=bindGamepadFocus(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,()=>this.menu.isOpen());
    const owner=inject(DestroyRef);
    owner.onDestroy(detach);
    let resize:ResizeObserver|undefined;
    afterNextRender(()=>{
      const stage=this.scene()?.nativeElement;
      if(!stage)return;
      const measure=()=>{const {width,height}=stage.getBoundingClientRect();this.sceneSize.set({width,height});};
      measure();resize=new ResizeObserver(measure);resize.observe(stage);
    });
    owner.onDestroy(()=>resize?.disconnect());
    this.run.trackInteraction({ lineIndex: this.lineIndex });
    effect(()=>{
      const previous=this.atStart()?[]:[{label:'Vorherige Zeile',icon:'previous' as const,run:()=>this.previous()}];
      this.menu.ways.set([...previous,...(this.narration.soundOn()&&this.narration.canSpeak(this.lineText(),this.audioUrl())?[{label:'Noch einmal anhören',icon:'sound' as const,run:()=>this.playVoice(false)}]:[]),{label:this.auto()?'Auto ausschalten':'Auto einschalten',icon:'next',run:()=>this.toggleAuto()}]);
    });
    inject(DestroyRef).onDestroy(()=>this.menu.ways.set([]));
    const onVisibility = ():void => this.hidden.set(this.document.hidden);
    this.document.addEventListener('visibilitychange',onVisibility);
    inject(DestroyRef).onDestroy(() => {
      this.finished=true;
      this.generation++;
      this.document.removeEventListener('visibilitychange',onVisibility);
      this.narration.stop();
    });
  }

  private readonly lines = computed<readonly DialogueLine[]>(() => this.config().lines);

  protected readonly currentLine = computed<DialogueLine | null>(
    () => this.lines()[this.lineIndex()] ?? null,
  );

  /** Angezeigt wird die Fassung, die zum Modus passt — im Vorlesemodus die kurze. */
  protected readonly lineText = computed<string>(() => {
    const line = this.currentLine();

    return line === null ? '' : this.narration.textFor(line.text, line.text_simple);
  });

  protected readonly speakerName = computed<string>(() => this.currentLine()?.name ?? '');

  protected readonly lineProgress = computed(() => ({
    current: this.lineIndex() + 1,
    total: this.lines().length,
  }));
  protected readonly atStart = computed(() => this.lineIndex() === 0);
  protected readonly atEnd = computed(() => this.lineIndex() + 1 >= this.lines().length);

  /** Speakers are staged at their authored sizes. Only the active pose shifts focus;
   * narration, playback and reader navigation never change the story's event count. */
  protected readonly isSpeaking = computed(() => {
    const active = this.narration.spokenLine();
    return active !== null && !this.isPaused() && active.text === this.lineText() && active.audioUrl===this.audioUrl();
  });

  // Every authored dialog always exposes the full text, regardless of old subtitle flags.
  protected readonly subtitleText = computed(() => this.currentLine()?.text ?? '');

  protected previous(): void {
    if (!this.menu.isOpen() && !this.finished && !this.atStart()) this.lineIndex.update(index => index - 1);
  }


  /** Aufnahme, falls die Zeile eine mitbringt — sonst spricht die Computerstimme. */
  protected readonly audioUrl = computed<string | undefined>(() => {
    const audioPath = this.currentLine()?.audio_path;

    // audio_path trägt bereits den vollen Unterpfad ("audio/voices/…") —
    // assetUrl() mit demselben Ordner nochmal davor ergäbe einen doppelten,
    // nicht existierenden Pfad.
    return audioPath === undefined
      ? undefined
      : this.content.assetUrl(this.context(), audioPath);
  });

  /** Each line owns its completion callback. Stale audio, manual navigation,
   * autoplay block and muted playback cannot advance this event. */
  private readonly speakCurrentLine = effect(() => {
    const line = this.currentLine();
    const index=this.lineIndex();
    untracked(() => {
      this.generation++;
      this.narration.stop();
      this.voiceStatus.set('idle');
      this.waitingToStart=false;
      if (line===null || this.finished) return;
      this.preload(index);
      if (!this.narration.autoSpeaks()) return;
      if (this.isPaused()) {this.waitingToStart=true;return;}
      this.playVoice(false);
    });
  });

  private readonly autoAdvance = effect(cleanup => {
    const index=this.lineIndex(),line=this.currentLine();
    if (!line || this.finished) return;
    const delay=()=>autoAdvanceDelay(this.auto(),this.voiceStatus(),this.narration.soundOn(),
      this.isPaused(),this.narration.autoSpeaks(),line.text,line.linger_ms ?? 450);
    const wait=delay();
    if (wait===null) return;
    const timer=this.document.defaultView?.setTimeout(()=>{
      if(index===this.lineIndex() && !this.finished && delay()!==null)this.next();
    },wait);
    cleanup(()=>{if(timer!==undefined)this.document.defaultView?.clearTimeout(timer);});
  });

  private wasPaused = false;
  private readonly pauseVoice = effect(() => {
    const paused=this.isPaused();
    untracked(()=>{
      if(paused) {
        this.wasPaused=true;
        this.narration.pause();
      } else if(this.wasPaused) {
        this.wasPaused=false;
        if(this.waitingToStart && this.narration.autoSpeaks())this.playVoice(false);
        else if(this.narration.spokenLine())this.narration.resume();
        else if(this.voiceStatus()==='waiting' || this.voiceStatus()==='playing')this.playVoice(false);
      }
    });
  });

  private readonly handleMuted = effect(()=>{
    if(!this.narration.soundOn())untracked(()=>{
      this.generation++;
      this.voiceStatus.set('idle');
      this.waitingToStart=false;
    });
  });

  protected playVoice(assisted:boolean):void {
    const line=this.currentLine();
    if(!line || this.finished || !this.narration.soundOn() || this.isPaused())return;
    if(assisted)this.narration.markAssisted();
    this.waitingToStart=false;
    const token=++this.generation;
    this.voiceStatus.set('waiting');
    this.narration.speak(this.lineText(),this.audioUrl(),event=>{
      if(token!==this.generation || this.finished || line!==this.currentLine())return;
      this.voiceStatus.set(event==='started'?'playing':event);
      if(event==='started' && this.isPaused())this.narration.pause();
    });
  }

  private preload(index:number):void {
    const imageCtor=this.document.defaultView?.Image;
    if(!imageCtor)return;
    for(const line of this.lines().slice(index,index+3)){
      const url=this.content.assetUrl(this.context(),line.sprite);
      if(this.prefetched.has(url))continue;
      this.prefetched.add(url);
      const image=new imageCtor();image.decoding='async';image.src=url;
    }
  }

  protected toggleAuto():void {
    this.auto.update(value=>!value);
    if(this.auto() && this.narration.autoSpeaks() && this.voiceStatus()==='blocked')this.playVoice(true);
  }

  protected next(): void {
    if (this.finished || this.menu.isOpen()) return;
    if (this.lineIndex() + 1 < this.lines().length) {
      this.lineIndex.update((index: number) => index + 1);
      return;
    }
    this.skip();
  }

  protected skip():void {
    if(this.finished || this.menu.isOpen())return;
    this.finished=true;
    this.generation++;
    this.narration.stop();
    this.voiceStatus.set('idle');
    this.finishStep({kind:'story'});
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
      this.document.querySelector('dialog:modal')) return;
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== ' ') return;
    const target = event.target;
    if (target instanceof HTMLElement &&
      target.closest('button, a, input, select, textarea, [contenteditable]')) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft') this.previous();
    else this.next();
  }

}
