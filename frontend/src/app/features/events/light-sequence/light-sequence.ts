import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  untracked,
  inject,
  input,
  signal,
  afterNextRender,
} from '@angular/core';

import type { LightSequenceConfig, StudioArtRect, StudioArtSlider } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { AudioOutputService } from '../../../services/audio-output.service';
import { GameStateService } from '../../../services/game-state.service';
import { MusicArchiveService } from '../../../services/music-archive.service';
import { MusicService } from '../../../services/music.service';
import type { MusicSession } from '../../../services/music-session';
import { NarrationService } from '../../../services/narration.service';
import { TaskCard } from '../../../ui/task-card/task-card';
import { StagePause } from '../../episode/stage-pause';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { DEFAULT_START_LENGTH, hitPad, lightPlaces, signalViews, sweptInstrumentKeys, studioSweep } from './light-sequence.types';
import type { InstrumentPoint, LightSignalView } from './light-sequence.types';

const LIGHT_ON_MS = 600;
const LIGHT_OFF_MS = 250;
const MISS_MS = 900;
const NEXT_ROUND_MS = 900;
const PRESS_MS = 350;

/** `waiting` vor dem ersten Zeigen, `pausing` zwischen zwei Durchgängen. */
type Stage = 'waiting' | 'showing' | 'answering' | 'pausing';

interface LitSignal {
  readonly id: string;
  readonly position: number;
}

/**
 * Eventtyp `light_sequence`: eine Folge aus Lichtern merken und nachtippen (`repeat`) oder ein
 * Muster zu Ende führen (`continue`).
 */
@Component({
  selector: 'qst-light-sequence',
  imports: [TaskCard],
  templateUrl: './light-sequence.html',
  styleUrls: ['./light-sequence.scss', './light-sequence-instrument.scss', './light-sequence-studio.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'[class.art-studio-host]':'!!studio()?.art_controls', '[class.episode-stage-fill]': 'scenePads() && !instrumentFailed()', '(window:keyup)':'releaseKey($event)', '(window:blur)':'releaseStudioInput()'},
})
export class LightSequence {
  private readonly haptic=learningHaptic();
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly document = inject(DOCUMENT);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<LightSequenceConfig>();
  readonly context = input.required<EventContext>();

  /** Bei `repeat` die längste geschaffte Folge, bei `continue` die gefüllten Plätze. */
  private readonly reached = signal(0);
  /** Je Stelle das zuerst getippte Signal. */
  private readonly answers = signal<readonly string[]>([]);
  private readonly mistakes = signal(0);

  private readonly stage = signal<Stage>('waiting');
  private questionDone = false;
  /** Richtig getippte Lichter der laufenden Länge, nach dem Neuladen wieder null. */
  private readonly entered = signal(0);
  protected readonly feedback = signal<'miss' | 'longer' | null>(null);
  protected readonly lit = signal<LitSignal | null>(null);
  /** Das eben getippte Signal. Ein kurzer Fingertipp zeigt `:active` kaum. */
  protected readonly pressed = signal<readonly string[]>([]);
  protected readonly swinging=signal<Readonly<Record<string,1|2>>>({});
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly menu=inject(StagePause,{optional:true});
  private readonly sweeps=new Map<number,{point:InstrumentPoint;last:string|null;stage:HTMLElement;owner:HTMLElement}>();
  protected readonly noteBursts=signal<readonly {key:string;id:number;note:string}[]>([]);
  private noteSerial=0;
  private noteTimers=new Map<number,ReturnType<typeof setTimeout>>();
  private pressTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private timingStart: number | null = null;
  private readonly speed = signal(1);
  private readonly recorded = signal<readonly { id:string; at:number; bank?:string }[]>([]);
  private recordingStart: number | null = null;
  private sampleStops: (()=>void)[] = [];
  private readonly audioOutput=inject(AudioOutputService);
  protected readonly studio=computed(()=>this.config().music_studio);
  protected readonly studioBank=signal('piano');
  protected readonly artStudio=computed(()=>this.studio()?.art_controls);
  // Authored artwork is the sole instrument input surface. Until its exact
  // raster is loaded there is no invisible musical input or fallback grid.
  protected readonly artInputBlocked=computed(()=>!!this.artStudio()&&
    (this.instrumentFailed()||this.instrumentDimensions()?.url!==this.instrumentUrl()));
  private readonly musicArchive=inject(MusicArchiveService);
  private readonly backgroundMusic=inject(MusicService);
  private readonly game=inject(GameStateService);
  protected readonly archivePlaying=signal(false);
  protected readonly archiveRecording=signal(false);
  protected readonly archiveFinishing=signal(false);
  protected readonly archiveSaving=signal(false);
  protected readonly archiveSaved=signal(false);
  protected readonly archiveBlob=signal<Blob|null>(null);
  protected readonly archiveTitle=signal('Mein Musikstück');
  protected readonly archiveNotice=signal('');
  private captureToken=0;
  private captureOwner:{profile:number;worldId:string;releaseId:string}|null=null;
  private archiveAudio:HTMLAudioElement|null=null;
  private archiveAudioUrl:string|null=null;
  private archiveMusicRelease:(()=>void)|null=null;
  private captureMusicRelease:(()=>void)|null=null;
  private destroyed=false;
  protected readonly musicInputBlocked=computed(()=>this.artInputBlocked()||this.archivePlaying());
  protected readonly canStartArchive=computed(()=>!this.musicInputBlocked()&&!this.archiveRecording()&&
    !this.archiveFinishing()&&!this.archiveSaving()&&(!this.archiveBlob()||this.archiveSaved()));
  protected setArchiveTitle(event:Event):void{
    this.archiveTitle.set(Array.from((event.target as HTMLInputElement).value).slice(0,120).join(''));
  }
  protected startArchiveRecording():void{
    if(!this.artStudio()||!this.canStartArchive()||this.menu?.isOpen())return;
    const profile=this.game.activeProfileId(),context=this.context();
    if(typeof profile!=='number'||this.game.playerKey()!==profile){
      this.archiveNotice.set('Melde dich in deinem Spielprofil an, um Musik aufzunehmen.');return;
    }
    const session=this.ensureStudio();
    if(!session||!session.recordingAvailable()){
      this.archiveNotice.set('Musikaufnahme ist hier nicht verfügbar. Aktiviere den Ton und versuche es noch einmal.');return;
    }
    const token=++this.captureToken;
    this.captureMusicRelease=this.backgroundMusic.suspendForPlayback();
    if(!session.startRecording(blob=>{
      if(this.destroyed||token!==this.captureToken)return;
      this.captureMusicRelease?.();this.captureMusicRelease=null;
      this.archiveRecording.set(false);this.archiveFinishing.set(false);
      if(!blob?.size){this.captureOwner=null;this.archiveNotice.set('Die Aufnahme konnte nicht beendet werden. Versuche es noch einmal.');return;}
      this.archiveBlob.set(blob);this.archiveSaved.set(false);
      this.archiveNotice.set('Deine Aufnahme ist fertig. Hör sie an oder speichere sie.');
    })){
      this.captureMusicRelease?.();this.captureMusicRelease=null;
      this.archiveNotice.set('Musikaufnahme konnte nicht gestartet werden. Versuche es noch einmal.');return;
    }
    this.captureOwner={profile,worldId:context.world_id,releaseId:context.release_id};
    this.archiveBlob.set(null);this.archiveSaved.set(false);
    this.archiveTitle.set('Mein Musikstück');this.archiveRecording.set(true);
    this.archiveNotice.set('Aufnahme läuft · bis zu 90 Sekunden');
    this.haptic(12);
  }
  protected finishArchiveRecording():void{
    if(!this.archiveRecording()||this.archiveFinishing())return;
    this.archiveFinishing.set(true);
    this.archiveNotice.set('Aufnahme wird beendet …');
    const token=this.captureToken;
    void this.studioSession?.finishRecording().catch(()=>{
      if(token!==this.captureToken||this.destroyed)return;
      this.cancelArchiveCapture();this.archiveNotice.set('Die Aufnahme konnte nicht beendet werden.');
    });
  }
  private cancelArchiveCapture():void{
    if(!this.archiveRecording()&&!this.archiveFinishing())return;
    this.captureToken++;
    this.studioSession?.cancelRecording();
    this.captureMusicRelease?.();this.captureMusicRelease=null;
    this.archiveRecording.set(false);this.archiveFinishing.set(false);
    this.captureOwner=null;
    this.archiveNotice.set('Aufnahme beendet. Du kannst eine neue Aufnahme starten.');
  }
  protected discardArchiveRecording():void{
    if(this.archiveRecording()||this.archiveFinishing()||this.archiveSaving()||this.archivePlaying())return;
    this.archiveBlob.set(null);this.archiveSaved.set(false);this.captureOwner=null;
    this.archiveNotice.set('');
  }
  protected async saveArchiveRecording():Promise<void>{
    const blob=this.archiveBlob(),owner=this.captureOwner;
    if(!blob||!owner||this.archiveSaved()||this.archiveSaving()||this.archivePlaying()||
      this.archiveRecording()||this.archiveFinishing())return;
    if(this.game.activeProfileId()!==owner.profile||this.game.playerKey()!==owner.profile){
      this.archiveNotice.set('Wechsle zurück zu deinem Spielprofil, um die Aufnahme zu speichern.');return;
    }
    this.archiveSaving.set(true);this.archiveNotice.set('Dein Musikstück wird gespeichert …');
    try{
      await this.musicArchive.save(owner.profile,{worldId:owner.worldId,releaseId:owner.releaseId,
        title:this.archiveTitle().trim()||'Mein Musikstück',blob});
      if(!this.destroyed&&this.game.playerKey()===owner.profile){this.archiveSaved.set(true);this.archiveNotice.set('Dein Musikstück liegt in deinem Musikalbum.');}
    }catch(error:unknown){
      if(!this.destroyed)this.archiveNotice.set(error&&typeof error==='object'&&'status' in error&&error.status===409?
        'Dein Musikalbum ist voll. Die Aufnahme bleibt hier zum Anhören.':
        'Speichern hat nicht geklappt. Deine Aufnahme bleibt hier — versuche es erneut.');
    }finally{if(!this.destroyed)this.archiveSaving.set(false);}
  }
  protected playArchiveRecording():void{
    const blob=this.archiveBlob();
    if(!blob||this.musicInputBlocked()||this.menu?.isOpen()||!this.narration.soundOn()||
      this.archiveRecording()||this.archiveFinishing()||this.archiveSaving())return;
    // Exclusively play the finished complete mix. No suspended beat is
    // resumed after playback; the next live note/beat is deliberate input.
    this.resumeBeat=false;this.halt();this.narration.stop();this.resumeBeat=false;
    const audio=this.document.createElement('audio'),url=URL.createObjectURL(blob);
    this.archiveAudio=audio;this.archiveAudioUrl=url;
    this.archiveMusicRelease=this.backgroundMusic.suspendForPlayback();
    audio.src=url;this.archivePlaying.set(true);
    audio.onended=()=>this.stopArchivePlayback();
    audio.onerror=()=>{this.stopArchivePlayback();this.archiveNotice.set('Die Aufnahme konnte nicht abgespielt werden.');};
    void audio.play().catch(()=>{
      if(this.archiveAudio!==audio)return;
      this.stopArchivePlayback();this.archiveNotice.set('Die Aufnahme konnte nicht abgespielt werden.');
    });
  }
  protected stopArchivePlayback():void{
    const audio=this.archiveAudio,url=this.archiveAudioUrl;
    this.archiveAudio=null;this.archiveAudioUrl=null;
    if(audio){audio.onended=null;audio.onerror=null;audio.pause();audio.removeAttribute('src');}
    if(url)URL.revokeObjectURL(url);
    this.archiveMusicRelease?.();this.archiveMusicRelease=null;
    this.archivePlaying.set(false);
  }
  protected cropSize(r:StudioArtRect):string{return (10000/r.width)+'% '+(10000/r.height)+'%';}
  protected cropPosition(r:StudioArtRect):string{
    const x=r.width===100?0:(r.x-r.width/2)*100/(100-r.width);
    const y=r.height===100?0:(r.y-r.height/2)*100/(100-r.height);
    return x+'% '+y+'%';
  }
  protected artSliderTop(s:StudioArtSlider,value:number):number{
    const handle=s.handle.height/s.track.height*100;
    return handle/2+(100-handle)*(1-value);
  }
  protected selectArtBeat(id:string):void{
    if(this.musicInputBlocked()||!this.studio()?.beats.some(b=>b.id===id))return;
    if(this.studioBeat()!==id)this.selectBeat(id);
    if(!this.studioPlaying()&&!this.beatRequested)this.startStudioBeat();
    this.haptic(10);
  }
  protected readonly studioBeat=signal('pop');
  protected readonly studioPlaying=signal(false);
  protected readonly studioVolume=signal(100);
  protected readonly studioBpm=signal(100);
  protected readonly platterAngle=signal(0);
  private studioSession:MusicSession|null=null;
  private studioGeneration=0;
  private pendingNotes:{url:string;at:number;owner?:number|string;token:number;semitones:number}[]=[];
  private noteToken=0;
  private heldNotes=new Map<number|string,{key:string;token:number;release?: (cancel?:boolean)=>void}>();
  private studioOwners=new Map<number,HTMLElement>();
  protected readonly heldStudioKeys=signal<readonly string[]>([]);
  private beatRequested=false;
  private resumeBeat=false;
  private scratchPointer:{id:number;x:number;y:number;at:number;element:HTMLElement}|null=null;
  protected studioBankName(id:string):string{return ({piano:'Klavier',guitar:'Gitarre',synth:'Synth',drums:'Drums'} as Record<string,string>)[id]??id;}
  protected studioBeatName(id:string):string{return ({pop:'Pop',edm:'EDM',lofi:'Lo-Fi',hiphop:'Hip-Hop'} as Record<string,string>)[id]??id;}
  private ensureStudio():MusicSession|null{
    if(!this.studio()||this.musicInputBlocked()||this.menu?.isOpen()||this.document.hidden||!this.narration.soundOn())return null;
    if(this.studioSession?.active)return this.studioSession;
    const session=this.sound.musicSession();if(!session)return null;
    this.studioSession=session;session.setVolume(this.studioVolume());session.setTempo(this.studioBpm());
    this.prepareBank();session.prepare([this.imageUrl(this.studio()!.scratch.sound_asset_id)]);
    return session;
  }
  private prepareBank():void{
    const bank=this.studio()?.banks.find(b=>b.id===this.studioBank());
    if(bank)this.studioSession?.prepare(bank.samples.map(x=>this.imageUrl(x.sound_asset_id)));
  }
  protected selectBank(id:string):void{
    if(this.musicInputBlocked()||!this.studio()?.banks.some(b=>b.id===id))return;
    this.studioBank.set(id);this.ensureStudio();this.prepareBank();this.haptic(10);
  }
  protected selectBeat(id:string):void{
    const beat=this.studio()?.beats.find(b=>b.id===id);if(this.musicInputBlocked()||!beat)return;
    const running=this.beatRequested||this.studioPlaying();
    this.stopStudioBeat();this.studioBeat.set(id);this.studioBpm.set(beat.bpm);
    if(running)this.startStudioBeat();this.haptic(10);
  }
  protected setStudioVolume(event:Event):void{
    if(this.musicInputBlocked())return;
    this.studioVolume.set(Number((event.target as HTMLInputElement).value));this.ensureStudio()?.setVolume(this.studioVolume());
  }
  protected setStudioBpm(event:Event):void{
    if(this.musicInputBlocked())return;
    this.studioBpm.set(Number((event.target as HTMLInputElement).value));this.ensureStudio()?.setTempo(this.studioBpm());
  }
  protected toggleStudioBeat():void{if(this.musicInputBlocked())return;if(this.studioPlaying()||this.beatRequested)this.stopStudioBeat();else this.startStudioBeat();this.haptic(10);}
  private startStudioBeat():void{
    this.beatRequested=true;const session=this.ensureStudio(),beat=this.studio()?.beats.find(b=>b.id===this.studioBeat());
    if(!session||!beat)return;
    this.beatRequested=false;this.studioPlaying.set(true);
    const generation=++this.studioGeneration;
    void session.startBeat({bpm:this.studioBpm(),lanes:beat.lanes.map(l=>({url:this.imageUrl(l.sound_asset_id),hits:l.hits}))}).then(ok=>{
      if(generation===this.studioGeneration&&!ok)this.studioPlaying.set(false);
    });
  }
  private stopStudioBeat():void{this.studioGeneration++;this.beatRequested=false;this.studioPlaying.set(false);this.studioSession?.stopBeat();}
  private syncHeld():void{this.heldStudioKeys.set([...new Set([...this.heldNotes.values()].map(v=>v.key))]);}
  private releaseStudioNote(owner:number|string,cancel=false):void{
    const note=this.heldNotes.get(owner);if(!note)return;note.release?.(cancel);this.heldNotes.delete(owner);this.syncHeld();
    if(cancel)this.pendingNotes=this.pendingNotes.filter(n=>n.owner!==owner);
  }
  private studioNote(view:LightSignalView,bankId=this.studioBank(),owner?:number|string):void{
    const sample=this.studio()?.banks.find(b=>b.id===bankId)?.samples.find(x=>x.signal_id===view.id);
    if(!sample)return;const url=this.imageUrl(sample.sound_asset_id),semitones=sample.semitones??0,session=this.ensureStudio();
    const token=++this.noteToken;if(owner!==undefined){this.releaseStudioNote(owner);this.heldNotes.set(owner,{key:view.id,token});this.syncHeld();}
    if(session){const release=session.note(url,semitones);if(owner!==undefined)this.heldNotes.set(owner,{key:view.id,token,release});}
    else if(this.narration.soundOn()&&!this.document.hidden&&!this.menu?.isOpen())this.pendingNotes=[...this.pendingNotes.slice(-15),{url,at:performance.now(),owner,token,semitones}];
  }
  protected scratchDown(event:PointerEvent):void{
    if(event.button!==0||this.musicInputBlocked()||this.scratchPointer||this.menu?.isOpen())return;
    const element=event.currentTarget as HTMLElement;
    this.scratchPointer={id:event.pointerId,x:event.clientX,y:event.clientY,at:performance.now(),element};
    try{element.setPointerCapture(event.pointerId);}catch{/* pointer ended */}
    this.ensureStudio();if(event.cancelable)event.preventDefault();
  }
  protected scratchMove(event:PointerEvent):void{
    const p=this.scratchPointer,studio=this.studio();if(!p||p.id!==event.pointerId||!studio||this.menu?.isOpen())return;
    const rect=p.element.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    const before=Math.atan2(p.y-cy,p.x-cx),after=Math.atan2(event.clientY-cy,event.clientX-cx);
    const angle=Math.atan2(Math.sin(after-before),Math.cos(after-before));
    const delta=angle*Math.max(1,rect.width/2),now=performance.now();
    this.platterAngle.update(n=>(n+angle*180/Math.PI)%360);
    this.ensureStudio()?.scratch(this.imageUrl(studio.scratch.sound_asset_id),delta,Math.max(1,now-p.at));
    this.scratchPointer={...p,x:event.clientX,y:event.clientY,at:now};
  }
  protected scratchEnd(event:PointerEvent):void{
    if(this.scratchPointer?.id!==event.pointerId)return;this.cancelScratch();
  }
  protected scratchKey(event:KeyboardEvent):void{
    if(this.musicInputBlocked()||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    const studio=this.studio();if(!studio)return;event.preventDefault();event.stopPropagation();
    const delta=event.key==='ArrowLeft'?-40:40;
    this.platterAngle.update(n=>(n+delta)%360);this.ensureStudio()?.scratch(this.imageUrl(studio.scratch.sound_asset_id),delta,80);
  }
  private cancelScratch():void{
    const p=this.scratchPointer;this.scratchPointer=null;
    if(p){try{if(p.element.hasPointerCapture(p.id))p.element.releasePointerCapture(p.id);}catch{/* detached owner */}}
    this.studioSession?.stopScratch();
  }
  protected readonly free = computed(() => this.config().mode === 'free_play');
  protected readonly countMode = computed(()=>this.config().mode==='count_taps');
  protected readonly taps = signal(0);
  protected readonly guided = computed(() => ['guided_melody','rhythm'].includes(this.config().mode));
  protected readonly showHint = computed(() => this.guided() && this.config().show_hint !== false && this.stage()==='answering' && !this.solved() ? this.config().sequence[this.reached()] : null);
  protected readonly recordCount = computed(() => this.recorded().length);
  protected readonly progress = computed(() => this.isRepeat() ? (this.solved() ? Math.min(this.length(),this.config().sequence.length) : this.entered()) : this.countMode() ? this.taps() : this.reached());
  protected readonly progressTotal = computed(() => this.isRepeat() ? Math.min(this.length(), this.config().sequence.length) : this.countMode() ? 0 : this.guided() ? this.config().sequence.length : this.config().hidden ?? 0);
  protected readonly progressSteps = computed(() => Array.from({length: this.progressTotal()}, (_, i) => i));
  protected readonly phase = computed(() => this.free() ? 'Klangaufnahme' : this.solved() ? 'Geschafft' :
    this.stage() === 'showing' ? 'Hören & merken' : this.stage() === 'pausing' ? 'Gleich geht es weiter' :
    this.isRepeat() || this.guided() ? (this.stage() === 'answering' ? 'Du spielst' : 'Hörbereit') : 'Du spielst');
  protected readonly playingRecording = signal(false);
  protected readonly instrument = computed(() => this.config().instrument_background !== undefined);
  private readonly compactTouch=this.document.defaultView?.matchMedia('(pointer:coarse) and (max-width:60rem), (pointer:coarse) and (max-height:30rem)');
  private readonly compactTouchState=signal(this.compactTouch?.matches??false);
  private readonly manualPadMode=signal<boolean|null>(null);
  // Free instruments are real playable scenes first, including coarse phones.
  // Legacy unregistered artwork retains its existing optional large pad bank.
  // Registered studio artwork never switches to a separate instrument UI.
  protected readonly padBank=computed(()=>!this.artStudio()&&(this.manualPadMode()??(!(this.free()&&this.instrument())&&this.compactTouchState())));
  protected readonly scenePads=computed(()=>this.instrument()&&!this.padBank());
  protected readonly instrumentUrl=computed(()=> {
    const asset=this.config().instrument_background;
    return asset ? this.imageUrl(asset) : null;
  });
  private readonly instrumentDimensions=signal<{url:string;ratio:number}|null>(null);
  private readonly failedInstrumentUrl=signal<string|null>(null);
  protected readonly instrumentAspect=computed(()=> {
    const dimensions=this.instrumentDimensions();
    return dimensions && dimensions.url===this.instrumentUrl() ? dimensions.ratio : 16/9;
  });
  protected readonly instrumentFailed=computed(()=>!!this.instrumentUrl()&&this.failedInstrumentUrl()===this.instrumentUrl());
  protected instrumentLoaded(event:Event,url:string):void {
    const image=event.target as HTMLImageElement;
    if(url!==this.instrumentUrl() || !image.naturalWidth || !image.naturalHeight)return;
    this.failedInstrumentUrl.set(null);
    this.instrumentDimensions.set({url,ratio:image.naturalWidth/image.naturalHeight});
  }
  protected instrumentError(url:string):void {
    if(url!==this.instrumentUrl())return;
    this.failedInstrumentUrl.set(url);
    if(this.artStudio()){
      this.instrumentDimensions.set(null);
      this.halt();
    }else{
      this.cancelSweeps();
      this.manualPadMode.set(true);
    }
  }
  protected readonly useHitShape=computed(()=>!this.instrument()||this.scenePads());
  protected retryInstrument():void{
    if(!this.artStudio()||!this.instrumentFailed())return;
    this.instrumentDimensions.set(null);
    this.failedInstrumentUrl.set(null);
  }
  protected togglePadBank():void {
    if(this.artStudio())return;
    this.cancelSweeps();this.cancelScratch();this.manualPadMode.set(!this.padBank());
  }


  protected readonly isRepeat = computed(() => this.config().mode === 'repeat');
  protected readonly signals = computed(() => signalViews(this.config().signals));
  private readonly length = computed(() =>
    this.reached() ? this.reached() + 1 : (this.config().start_length ?? DEFAULT_START_LENGTH),
  );
  protected readonly solved = computed(() => {
    const { sequence, hidden = 0 } = this.config();
    return this.free() || this.reached() >= ((this.isRepeat() || this.guided() || this.countMode()) ? sequence.length : hidden);
  });
  protected readonly locked = computed(
    () => !this.free() && (this.solved() || ((this.isRepeat() || this.guided()) && this.stage() !== 'answering')),
  );

  protected readonly places = computed(() => {
    const { sequence, hidden = 0 } = this.config();
    if(this.guided()) return lightPlaces(sequence.map((id,index)=>index<this.reached()?id:null),this.signals());
    if (!this.isRepeat()) {
      const filled = sequence.length - hidden + this.reached();
      return lightPlaces(sequence.map((id: string, index: number) => (index < filled ? id : null)), this.signals());
    }
    const length = Math.min(this.length(), sequence.length);
    const filled = this.solved() ? length : this.entered();
    return lightPlaces(
      sequence.slice(0, length).map((id: string, index: number) => (index < filled ? id : null)),
      this.signals(),
    );
  });

  protected readonly questionText = computed(() => {
    const { question, question_simple } = this.config();
    return this.narration.textFor(question, question_simple);
  });
  protected readonly questionAudioUrl = computed(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );
  protected readonly notice = computed<string | null>(() => {
    if (this.free()) return 'Spiele deine eigenen Klänge.';
    if(this.countMode() && !this.solved()) return this.feedback()==='miss'?'Versuche die Anzahl noch einmal.':null;
    if (this.guided() && this.stage() === 'showing') return 'Hör und schau genau hin.';
    if (this.solved()) return this.mistakes() === 0 ? 'Alle Lichter richtig!' : 'Geschafft!';
    if (this.feedback() === 'miss') return 'Schau noch einmal hin';
    if (this.feedback() === 'longer') return 'Richtig! Jetzt eins mehr.';
    if (this.stage() === 'showing') return 'Schau genau hin.';
    return this.stage() === 'answering' ? 'Jetzt du' : null;
  });
  /** Was die Live-Region beim Zeigen ansagt. Die Stelle unterscheidet zwei gleiche Lichter. */
  protected readonly announcement = computed(() => {
    const lit = this.lit();
    const label = this.signals().find((view: LightSignalView) => view.id === lit?.id)?.label;
    return lit && label ? `Licht ${lit.position + 1}: ${label}` : '';
  });

  constructor() {
    effect(()=>{const studio=this.studio();if(!studio)return;const context=this.audioOutput.running(),enabled=this.narration.soundOn(),paused=this.menu?.isOpen();
      untracked(()=>{
        if(!enabled){this.resumeBeat=false;this.stopStudio();return;}
        if(paused){this.resumeBeat=this.resumeBeat||this.studioPlaying()||this.beatRequested;this.halt();return;}
        if(context&&!this.document.hidden){
          const session=this.ensureStudio();if(session){for(const note of this.pendingNotes)if(performance.now()-note.at<450){const release=session.note(note.url,note.semitones);if(note.owner!==undefined){const held=this.heldNotes.get(note.owner);if(held&&held.token===note.token)this.heldNotes.set(note.owner,{...held,release});else release();}}this.pendingNotes=[];}
          if(this.resumeBeat){this.resumeBeat=false;this.startStudioBeat();}else if(this.beatRequested)this.startStudioBeat();
        }else if(!context&&this.studioSession?.active){this.resumeBeat=this.resumeBeat||this.studioPlaying()||this.beatRequested;this.stopStudio();}
      });
    });
    effect(()=>{if(this.free()&&!this.studio()&&this.menu?.isOpen())untracked(()=>this.halt());});
    effect(()=>{const studio=this.studio();if(studio)untracked(()=>{this.studioVolume.set(studio.volume??100);this.studioBpm.set(studio.bpm??studio.beats.find(b=>b.id===this.studioBeat())?.bpm??100);});});

    learningControls(()=>{if(!this.playingRecording())return false;this.halt();this.playingRecording.set(false);return true;});
    const resize=(event:MediaQueryListEvent):void=>{this.compactTouchState.set(event.matches);};
    this.compactTouch?.addEventListener('change',resize);
    inject(DestroyRef).onDestroy(()=>this.compactTouch?.removeEventListener('change',resize));
    this.run.trackInteraction({ reached: this.reached, answers: this.answers, mistakes: this.mistakes, rhythmTapCount:this.taps });

    afterNextRender(()=> {
      for(const pad of this.signals()) if(pad.sound_asset_id) this.sound.preload(this.imageUrl(pad.sound_asset_id));
    });
    const onVisibilityChange = (): void => this.followVisibility();
    this.document.addEventListener('visibilitychange', onVisibilityChange);
    inject(DestroyRef).onDestroy(() => {
      this.destroyed=true;
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
      this.halt();
    });
  }

  private readonly failedImages = signal<ReadonlySet<string>>(new Set());

  protected signalImage(view: LightSignalView): string | undefined {
    return view.image && !this.failedImages().has(view.image) ? view.image : undefined;
  }

  protected markImageFailed(image: string): void {
    this.failedImages.update(images => new Set([...images, image]));
  }

  protected showSignalCaption(view: LightSignalView): boolean {
    if (this.signalImage(view) || (this.scenePads() && view.height !== undefined)) return false;
    // Color and shape are already visible. Keep names only when the fallback
    // represents something else (such as note names or an unpictured sound).
    return !/^(?:gold(?:en)?|gelb|orange|rot|rosa|pink|lila|violett|blau|grün|türkis|braun|weiß|schwarz|grau|kreis|dreieck|quadrat|raute|sechseck|diamond|circle|triangle|square|hexagon)$/iu.test(view.label.trim());
  }

  protected imageUrl(image: string): string {
    return this.content.assetUrl(this.context(), image);
  }

  protected startAfterQuestion(): void {
    if (this.questionDone) return;
    this.questionDone = true;
    if(this.isRepeat() || this.guided()) this.show();
  }

  protected show(): void {
    if ((!this.isRepeat() && !this.guided()) || this.solved() || this.document.hidden || !this.questionDone) return;
    this.halt();
    this.narration.stop();
    this.entered.set(0);
    this.timingStart=null;
    this.feedback.set(null);
    this.stage.set('showing');
    this.light(0);
  }

  private withinPad(event: MouseEvent, view: LightSignalView): boolean {
    if (!view.hit_shape || !this.useHitShape()) return true;
    const shape = (event.currentTarget as HTMLElement).querySelector('.light-sequence__light');
    const area = shape?.getBoundingClientRect();
    return !!area?.width && !!area.height &&
      hitPad(view, (event.clientX - area.left) * 100 / area.width, (event.clientY - area.top) * 100 / area.height);
  }

  protected pointerPad(event: PointerEvent, view: LightSignalView): void {
    // Count taps are discrete native clicks, so touch and assistive activation
    // use exactly one path. Rhythm/instrument pads still sound on pointerdown.
    if(this.musicInputBlocked()||this.countMode()||event.button!==0||!this.withinPad(event,view)||this.menu?.isOpen())return;
    if(this.free()&&this.scenePads()&&view.hit_shape==='rectangle'&&view.height!==undefined){
      const owner=event.currentTarget as HTMLElement,stage=owner.parentElement;
      const point=stage&&this.instrumentPoint(stage,event);
      if(stage&&point){
        this.sweeps.set(event.pointerId,{point,last:view.id,stage,owner});
        try{owner.setPointerCapture(event.pointerId);}catch{/* pointer ended */}
        if(event.cancelable)event.preventDefault();
      }
    }
    if(this.studio()){
      if(!this.sweeps.has(event.pointerId)){const owner=event.currentTarget as HTMLElement;this.studioOwners.set(event.pointerId,owner);try{owner.setPointerCapture(event.pointerId);}catch{/* pointer ended */}}
      this.tap(view,event.pointerId);
    }else this.tap(view);
  }
  private instrumentPoint(stage:HTMLElement,event:PointerEvent):InstrumentPoint|null{
    const rect=stage.getBoundingClientRect();return rect.width&&rect.height
      ? [(event.clientX-rect.left)*100/rect.width,(event.clientY-rect.top)*100/rect.height] : null;
  }
  protected sweepPad(event:PointerEvent):void{
    const sweep=this.sweeps.get(event.pointerId);if(!sweep||this.menu?.isOpen())return;
    const point=this.instrumentPoint(sweep.stage,event);if(!point||Math.hypot(point[0]-sweep.point[0],point[1]-sweep.point[1])<.001)return;
    const studio=this.studio();
    const crossed=studio?studioSweep(this.signals(),sweep.point,point,sweep.last,studio.black_keys):sweptInstrumentKeys(this.signals(),sweep.point,point,sweep.last);
    this.sweeps.set(event.pointerId,{...sweep,point,last:crossed.current});
    for(const view of crossed.entered)this.tap(view,studio?event.pointerId:undefined);
    if(studio&&!crossed.current)this.releaseStudioNote(event.pointerId);
  }
  protected endSweep(event:PointerEvent):void{
    if(event.type==='pointerup')this.sweepPad(event);this.sweeps.delete(event.pointerId);
    if(this.studio()){this.releaseStudioNote(event.pointerId,event.type!=='pointerup');this.studioOwners.delete(event.pointerId);}
  }
  private cancelSweeps():void{
    for(const [id,sweep] of this.sweeps){try{if(sweep.owner.hasPointerCapture(id))sweep.owner.releasePointerCapture(id);}catch{/* detached owner */}}
    this.sweeps.clear();
    for(const [id,owner] of this.studioOwners){try{if(owner.hasPointerCapture(id))owner.releasePointerCapture(id);}catch{/* detached owner */}}this.studioOwners.clear();
    for(const owner of [...this.heldNotes.keys()])this.releaseStudioNote(owner,true);
  }

  protected keyboardPad(event: MouseEvent, view: LightSignalView): void {
    if (event.detail === 0 || (this.countMode() && this.withinPad(event, view))) this.tap(view);
  }

  protected tap(view: LightSignalView,owner?:number|string): void {
    if (this.musicInputBlocked()||this.locked()||this.menu?.isOpen()) return;
    if(this.playingRecording()) { clearTimeout(this.timer); this.playingRecording.set(false); }
    this.playPad(view,undefined,owner);this.haptic(10);
    if(this.free()) {if(this.artStudio())return;if(this.recordingStart===null)this.recordingStart=performance.now(); if(this.recorded().length<64) this.recorded.update(r=>[...r,{id:view.id,at:performance.now()-(this.recordingStart??0),...(this.studio()?{bank:this.studioBank()}: {})}]);return;}
    if(this.countMode()) {this.feedback.set(null);this.taps.update(n=>Math.min(64,n+1));return;}
    if (this.isRepeat()) this.repeat(view.id);
    else if(this.guided()) this.guide(view.id);
    else this.fill(view.id);
  }

  protected finish(): void {
    if (!this.solved()) return;
    this.halt();
    this.narration.stop();
    if(this.free()) {this.finishStep({kind:'story'});return;}
    this.finishStep({
      kind: 'scored',
      answer: this.answers(),
      correctFirstTry: this.mistakes() === 0,
      retries: this.mistakes(),
    });
  }

  protected undoTap():void {if(this.solved() || this.taps()===0) return; this.haptic(10);this.feedback.set(null);this.taps.update(n=>Math.max(0,n-1));}
  protected checkTapCount():void {
    if(!this.countMode() || this.solved() || this.taps()===0) return;
    if(this.answers().length===0) this.answers.set(Array.from({length:this.taps()},()=>this.signals()[0].id));
    if(this.taps()===this.config().sequence.length) {this.haptic(16);this.reached.set(this.taps());}
    else {this.haptic(10);this.mistakes.update(n=>n+1);this.feedback.set('miss');}
  }
  protected tapKey(event: KeyboardEvent): void {
    if (this.musicInputBlocked() || event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.key==='Enter'||event.key===' ') return;
    if((event.target as HTMLElement|null)?.matches("input,textarea,select"))return;
    const view = this.signals().find(v => v.key?.toLowerCase() === event.key.toLowerCase());
    if(view) {event.preventDefault();this.tap(view,this.studio()?event.key.toLowerCase():undefined);}
  }

  protected releaseKey(event:KeyboardEvent):void{if(this.studio())this.releaseStudioNote(event.key.toLowerCase());}
  protected releaseStudioInput():void{if(this.studio()){this.cancelSweeps();this.cancelScratch();}}

  protected slower():void {this.speed.update(s => s===1 ? 1.5 : 1); this.show();}
  protected clearRecording():void {this.halt();this.recorded.set([]);this.recordingStart=null;}
  protected replayRecording():void {
    const pads=this.recorded();
    if(this.musicInputBlocked() || !this.free() || pads.length===0) return;
    clearTimeout(this.timer);
    this.playingRecording.set(true);
    const step=(i:number):void=>{
      const start=i;
      do{const view=this.signals().find(s=>s.id===pads[i]?.id);if(view)this.playPad(view,pads[i].bank);i++;}while(this.studio()&&i<pads.length&&pads[i].at-pads[start].at<12);
      if(i<pads.length)this.timer=setTimeout(()=>step(i),Math.min(5000,Math.max(this.studio()?0:30,pads[i].at-pads[start].at)));
      else this.timer=setTimeout(() => this.playingRecording.set(false), PRESS_MS);
    };
    step(0);
  }
  private playPad(view: LightSignalView,bankId?:string,owner?:number|string):void {
    if(this.studio())this.studioNote(view,bankId,owner);
    else if(view.sound_asset_id) {this.sampleStops.push(this.sound.playFile(this.imageUrl(view.sound_asset_id),true));if(this.sampleStops.length>24)this.sampleStops.shift()?.();}
    else this.sound.tone(view.toneStep);
    this.flash(view);
    if(this.free())this.emitNote(view.id);
  }
  private emitNote(key:string):void{
    const id=++this.noteSerial,old=this.noteBursts();
    if(old.length>=16){clearTimeout(this.noteTimers.get(old[0].id));this.noteTimers.delete(old[0].id);}
    this.noteBursts.set([...old.slice(-15),{key,id,note:id%3===0?'♫':'♪'}]);
    this.noteTimers.set(id,setTimeout(()=>{this.noteBursts.update(notes=>notes.filter(note=>note.id!==id));this.noteTimers.delete(id);},850));
  }
  private flash(view: LightSignalView): void {
    const id=view.id, swing=view.reaction==='swing' && !!this.signalImage(view);
    if(swing)this.swinging.update(previous=>({...previous,[id]:previous[id]===1?2:1}));
    clearTimeout(this.pressTimers.get(id));
    if(!this.pressed().includes(id)) this.pressed.update(ids=>[...ids,id]);
    this.pressTimers.set(id,setTimeout(() => {
      this.pressed.update(ids=>ids.filter(x=>x!==id));
      this.pressTimers.delete(id);
      if(swing)this.swinging.update(previous=>Object.fromEntries(Object.entries(previous).filter(([key])=>key!==id)));
    }, swing?560:PRESS_MS));
  }

  private light(position: number): void {
    const length=this.guided()?this.config().sequence.length:this.length();
    const id = position < length ? this.config().sequence[position] : undefined;
    if (id === undefined) {
      this.stage.set('answering');
      this.timingStart=null;
      return;
    }
    this.lit.set({ id, position });
    const view=this.signals().find(v=>v.id===id);
    if(view) this.playPad(view);
    const times=this.config().timing_ms;
    const interval = ((times && position+1<times.length ? times[position+1]-times[position] : this.config().step_ms ?? LIGHT_ON_MS+LIGHT_OFF_MS)*this.speed());
    const on=Math.min(LIGHT_ON_MS,interval*.8);
    this.timer = setTimeout(() => {
      this.lit.set(null);
      this.timer = setTimeout(() => this.light(position + 1), Math.max(0,interval-on));
    }, on);
  }

  private guide(id:string):void {
    const index=this.reached(),config=this.config();
    this.remember(index,id);
    const now=performance.now();
    const timings=config.timing_ms;
    const expected=timings ? timings[index]-timings[0] : index*(config.step_ms??600);
    if(index===0) this.timingStart=now;
    const timingGood=config.mode!=='rhythm'|| index===0 || this.timingStart===null || Math.abs(now-this.timingStart-expected*this.speed()) <= (config.timing_tolerance_ms ?? 600);
    if(id===config.sequence[index] && timingGood) {
      this.reached.update(n=>n+1);this.feedback.set(null);
    } else {
      this.mistakes.update(n=>n+1);this.feedback.set('miss');
      // Restart the timing at the current note, so the learner can always recover.
      if(config.mode==='rhythm') this.timingStart=now-expected*this.speed();
    }
  }

  private repeat(id: string): void {
    const position = this.entered();
    const length = this.length();
    this.remember(position, id);

    if (id !== this.config().sequence[position]) {
      this.mistakes.update((count: number) => count + 1);
      this.entered.set(0);
      this.replay('miss', MISS_MS);
      return;
    }

    this.feedback.set(null);
    this.entered.set(position + 1);
    if (position + 1 < length) return;
    this.reached.set(length);
    this.sound.play('gate_right');
    if (!this.solved()) {
      this.entered.set(0);
      this.replay('longer', NEXT_ROUND_MS);
    }
  }

  private replay(feedback: 'miss' | 'longer', delay: number): void {
    this.feedback.set(feedback);
    this.stage.set('pausing');
    this.timer = setTimeout(() => this.show(), delay);
  }

  private fill(id: string): void {
    const { sequence, hidden = 0 } = this.config();
    const place = this.reached();
    this.remember(place, id);
    clearTimeout(this.timer);

    if (id === sequence[sequence.length - hidden + place]) {
      this.feedback.set(null);
      this.reached.set(place + 1);
      return;
    }

    this.mistakes.update((count: number) => count + 1);
    this.feedback.set('miss');
    this.timer = setTimeout(() => this.feedback.set(null), MISS_MS);
  }

  private remember(place: number, id: string): void {
    if (this.answers().length === place) {
      this.answers.update((answers: readonly string[]) => [...answers, id]);
    }
  }

  private stopStudio():void{this.cancelArchiveCapture();this.stopArchivePlayback();this.stopStudioBeat();this.cancelScratch();this.cancelSweeps();this.pendingNotes=[];this.studioSession?.stop();this.studioSession=null;}

  private halt(): void {
    this.stopStudio();
    clearTimeout(this.timer);
    this.playingRecording.set(false);
    for(const timer of this.pressTimers.values()) clearTimeout(timer);
    this.pressTimers.clear();
    for(const timer of this.noteTimers.values())clearTimeout(timer);
    this.noteTimers.clear();this.noteBursts.set([]);this.cancelSweeps();
    this.lit.set(null);
    this.pressed.set([]);
    this.swinging.set({});
    for(const cancel of this.sampleStops) cancel();
    this.sampleStops=[];
    this.sound.stop();
  }

  /** Verdeckt steht alles still, bei der Rückkehr beginnt das Zeigen von vorn. */
  private followVisibility(): void {
    if (this.document.hidden) {
      this.resumeBeat=!this.archivePlaying()&&(this.resumeBeat||this.studioPlaying()||this.beatRequested);
      this.halt();
      if (!this.isRepeat()) this.feedback.set(null);
    } else if(this.studio()&&this.resumeBeat){
      this.resumeBeat=false;this.startStudioBeat();
    } else if (this.stage() !== 'answering') {
      this.show();
    }
  }
}
