import { DOCUMENT } from '@angular/common';
import { DestroyRef, Service, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import type { Hearing } from '../models/learning.types';
import { AuthService } from './auth.service';
import { DraftPreviewService } from './draft-preview.service';

const STORAGE_KEY = 'questoria.narration.v1';
/** Namenszusätze der natürlich klingenden Stimmen in Edge, Chrome und Safari. */
const NATURAL_VOICE = /natural|neural|google|premium|enhanced|erweitert/i;

export type ReadingMode = 'listen' | 'read';

interface NarrationSettings {
  readonly mode: ReadingMode;
  readonly soundOn: boolean;
}

export type NarrationPlaybackEvent = 'started' | 'ended' | 'error' | 'blocked';

export interface SpokenLine {
  readonly text: string;
  readonly audioUrl: string | undefined;
}

/** Availability is independent of autoplay/reading mode and the global mute. */
export function narrationAvailable(text:string,audioUrl:string|undefined,audioSupported:boolean,synthesisSupported:boolean):boolean {
  return (!!audioUrl?.trim() && audioSupported) || (!!text.trim() && synthesisSupported);
}

const DEFAULT_SETTINGS: NarrationSettings = { mode: 'listen', soundOn: true };

/**
 * Spricht Text vor — per Aufnahme, sonst per Computerstimme — und hält Modus-
 * und Ton-Einstellung im Browser-Speicher (Muster: `ProgressService`). Kein
 * Screen ruft `speechSynthesis`/`Audio` selbst auf, nur dieser Dienst.
 */
@Service()
export class NarrationService {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;
  private readonly localStorage = this.storage();
  private storage():Storage|undefined{try{return this.window?.localStorage;}catch{return undefined;}}
  private readonly preview = inject(DraftPreviewService);

  private readonly initialSettings = this.readSettings();
  readonly mode = signal<ReadingMode>(this.initialSettings.mode);
  readonly soundOn = signal<boolean>(this.initialSettings.soundOn);
  readonly autoplayBlocked = signal(false);
  /** Welt mit `spoken_everything`: Lautsprecher an jedem Text, neue Zeilen spielen nach bewusstem Start. */
  readonly spokenEverything = signal(false);
  /** Der erste bewusste Start (großer Lautsprecherknopf) ist für diese Welt geschehen. */
  readonly spokenStarted = signal(false);
  private activeWorldId: string | null = null;
  private recordingOnly=false;
  private recordingRate=1;

  private readonly currentLine = signal<SpokenLine | null>(null);
  /** Was gerade zu hören ist, `null` bei Stille. */
  readonly spokenLine = this.currentLine.asReadonly();

  private currentAudio: HTMLAudioElement | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private pendingText: string | null = null;
  private pendingAudioUrl: string | undefined;
  private unlockListener:(()=>void)|null=null;
  private pauseReasons=new Set<string>();
  private watchdog:ReturnType<typeof setTimeout>|undefined;
  private started=false;
  private playEpoch=0;
  private lastAudioTime=-1;
  private queued=false;
  private audioAttempt=0;
  private playbackListener: ((event: NarrationPlaybackEvent) => void) | undefined;

  /** Was seit Beginn der laufenden Aufgabe zu hören war, für das Lernprotokoll. */
  readonly taskHearingState=signal<Readonly<{mode:Hearing['mode'];audioFailed:boolean}>>({mode:'read',audioFailed:false});

  constructor() {
    // Chrome lädt die Stimmenliste erst nach der ersten Abfrage.
    this.window?.speechSynthesis?.getVoices();
    const visibility=()=>this.setPaused('visibility',this.document.hidden);visibility();
    this.document.addEventListener('visibilitychange',visibility);
    inject(DestroyRef).onDestroy(()=>{this.document.removeEventListener('visibilitychange',visibility);this.stop();});
    inject(AuthService)
      .sessionChanged$.pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.stop();
      });
  }

  startTask(): void {
    this.taskHearingState.set({mode:this.autoSpeaks()?'heard':'read',audioFailed:false});
  }

  /** Merkt sich die betretene Welt und ob sie „alles hörbar“ verlangt. */
  activateWorld(worldId: string, spokenEverything: boolean): void {
    this.activeWorldId = worldId;
    this.spokenEverything.set(spokenEverything);
    this.spokenStarted.set(spokenEverything && this.readSpokenStarted(worldId));
  }

  /** Verlässt die Welt: außerhalb gilt wieder die gewohnte Knopfgröße. */
  leaveWorld(): void {
    this.stop();
    this.activeWorldId = null;
    this.spokenEverything.set(false);
    this.spokenStarted.set(false);
  }

  /** Großer Lautsprecherknopf beim Betreten der Welt: ab jetzt spielen neue Zeilen einmal automatisch. */
  confirmSpokenStart(): void {
    if (!this.spokenEverything()) {
      return;
    }
    const worldId = this.activeWorldId;
    if (worldId !== null) {
      try{this.localStorage?.setItem(`${STORAGE_KEY}.spoken.${worldId}`, '1');}catch{/* optional storage */}
    }
    this.spokenStarted.set(true);
    this.unlock();
  }

  canSpeak(text:string,audioUrl?:string):boolean {
    return narrationAvailable(text,audioUrl,typeof this.window?.Audio==='function',
      !!this.window?.speechSynthesis && typeof this.window?.SpeechSynthesisUtterance==='function');
  }

  /** Spielt eine neue Zeile oder Aufgabenanweisung von allein an. */
  autoSpeaks(): boolean {
    if (!this.soundOn()) {
      return false;
    }

    return this.mode() === 'listen' || (this.spokenEverything() && this.spokenStarted());
  }

  private readSpokenStarted(worldId: string): boolean {
    try{return this.localStorage?.getItem(`${STORAGE_KEY}.spoken.${worldId}`) === '1';}catch{return false;}
  }

  /** Jemand lässt sich etwas vorlesen, das im Lesemodus sonst still bliebe. */
  markAssisted():void {this.taskHearingState.update(h=>h.mode==='assisted'?h:{...h,mode:'assisted'});}
  markHeard():void {this.taskHearingState.update(h=>h.mode==='read'?{...h,mode:'heard'}:h);}
  private markAudioFailed():void {this.taskHearingState.update(h=>h.audioFailed?h:{...h,audioFailed:true});}
  taskHearing():Hearing{return this.taskHearingState();}

  setMode(mode: ReadingMode): void {
    if (mode === 'listen') {
      this.markHeard();
    }

    this.mode.set(mode);
    this.persist();
  }

  toggleSound(): void {
    const nextSoundOn = !this.soundOn();
    this.soundOn.set(nextSoundOn);
    this.persist();

    if (!nextSoundOn) {
      this.stop();
    }
  }

  textFor(full: string, simple: string | undefined): string {
    return this.mode() === 'listen' ? (simple ?? full) : full;
  }

  /** Phoneme lessons require the supplied recording; letter names are not sounds. */
  speakRecording(text:string,audioUrl:string,rate:number,listener:(event:NarrationPlaybackEvent)=>void):void {
    this.stop();
    if(!this.soundOn()||!audioUrl){this.markAudioFailed();listener('error');return;}
    this.recordingOnly=true;this.recordingRate=rate;
    this.playbackListener=listener;this.currentLine.set({text,audioUrl});this.playAudio(text,audioUrl);
  }
  speak(text: string, audioUrl?: string, listener?: (event: NarrationPlaybackEvent) => void): void {
    this.stop();

    if (!this.soundOn()) {
      listener?.('error');
      return;
    }

    this.playbackListener = listener;
    this.currentLine.set({ text, audioUrl });

    if (audioUrl) {
      this.playAudio(text, audioUrl);
      return;
    }

    this.speakWithSynthesis(text);
  }

  pause():void {this.setPaused('event',true);}
  resume():void {this.setPaused('event',false);}
  /** Independent owners cannot accidentally resume another owner's pause. */
  setPaused(reason:string,paused:boolean):void {
    const before=this.pauseReasons.size>0;
    if(paused)this.pauseReasons.add(reason);else this.pauseReasons.delete(reason);
    if(before===(this.pauseReasons.size>0))return;
    if(paused){this.clearWatchdog();this.playEpoch++;this.currentAudio?.pause();if(this.currentUtterance&&this.queued)this.window?.speechSynthesis?.pause();}
    else if(this.soundOn()){if(this.currentAudio)this.startAudio(this.currentAudio);if(this.currentUtterance)this.startSynthesis(this.currentUtterance);}
  }
  private clearWatchdog():void {clearTimeout(this.watchdog);this.watchdog=undefined;}
  private guard(ms:number,action:()=>void):void {this.clearWatchdog();if(!this.pauseReasons.size)this.watchdog=setTimeout(action,ms);}
  private clearAudio():void {
    const audio=this.currentAudio;this.currentAudio=null;this.playEpoch++;
    if(audio){audio.pause();audio.removeAttribute('src');audio.load();}
  }
  private clearUtterance():void {
    const old=this.currentUtterance;this.currentUtterance=null;this.queued=false;if(old)this.window?.speechSynthesis?.cancel();
  }
  stop():void{
    this.clearWatchdog();this.clearAudio();this.clearUtterance();this.recordingOnly=false;this.recordingRate=1;this.started=false;
    this.pauseReasons.delete('event');this.playbackListener=undefined;this.currentLine.set(null);this.pendingText=null;this.pendingAudioUrl=undefined;this.autoplayBlocked.set(false);this.detachUnlockListener();
  }
  unlock():void {
    this.detachUnlockListener();this.autoplayBlocked.set(false);
    const text=this.pendingText,url=this.pendingAudioUrl,listener=this.playbackListener;this.pendingText=null;this.pendingAudioUrl=undefined;
    if(text!==null)this.speak(text,url,listener);
  }
  private playAudio(text:string,url:string,attempt=0):void{
    const ctor=this.window?.Audio;
    if(!ctor){this.markAudioFailed();if(this.recordingOnly)this.failRecording();else this.speakWithSynthesis(text);return;}
    let audio:HTMLAudioElement;
    try{audio=new ctor(url);}catch{this.markAudioFailed();if(this.recordingOnly)this.failRecording();else this.speakWithSynthesis(text);return;}
    this.currentAudio=audio;this.started=false;this.lastAudioTime=-1;this.audioAttempt=attempt;audio.playbackRate=this.recordingRate;
    audio.addEventListener('playing',()=>{if(this.currentAudio!==audio)return;if(!this.started){this.started=true;this.playbackListener?.('started');}if(this.currentAudio===audio)this.watchAudio(audio);});
    audio.addEventListener('timeupdate',()=>{if(this.currentAudio===audio&&this.started&&audio.currentTime>this.lastAudioTime+.02){this.lastAudioTime=audio.currentTime;this.watchAudio(audio);}});
    audio.addEventListener('ended',()=>{if(this.currentAudio===audio){this.clearWatchdog();this.clearAudio();this.currentLine.set(null);this.completePlayback('ended');}});
    audio.addEventListener('error',()=>{if(this.currentAudio===audio)this.audioFailed(audio);});
    if(!this.pauseReasons.size)this.startAudio(audio);
  }
  private startAudio(audio:HTMLAudioElement):void{
    if(this.currentAudio!==audio||this.pauseReasons.size)return;this.watchAudio(audio);const epoch=++this.playEpoch;
    try{void Promise.resolve(audio.play()).catch((error:unknown)=>{
      if(this.currentAudio!==audio||this.pauseReasons.size||epoch!==this.playEpoch)return;
      const line=this.currentLine();if(!line)return;
      if(!this.started&&(error as {name?:string})?.name==='NotAllowedError'){if(this.recordingOnly)this.failRecording();else this.markAutoplayBlocked(line.text,line.audioUrl);}
      else this.audioFailed(audio);
    });}catch{this.audioFailed(audio);}
  }
  /** Watch actual progress, not the length of a scene or a recording. */
  private watchAudio(audio:HTMLAudioElement):void{this.guard(this.started?15000:8000,()=>{if(this.currentAudio===audio)this.audioFailed(audio);});}
  private audioFailed(audio:HTMLAudioElement):void{
    const line=this.currentLine();if(this.currentAudio!==audio||!line)return;
    const attempt=this.audioAttempt;this.clearWatchdog();this.clearAudio();
    if(this.recordingOnly){if(line.audioUrl)this.preview.report('media_missing',this.preview.assetOf(line.audioUrl));this.failRecording();return;}
    if(!this.started&&this.spokenEverything()&&attempt===0&&line.audioUrl){this.playAudio(line.text,line.audioUrl,1);return;}
    this.markAudioFailed();if(line.audioUrl)this.preview.report('media_missing',this.preview.assetOf(line.audioUrl));
    if(this.started){this.currentLine.set(null);this.completePlayback('error');return;}
    this.speakWithSynthesis(line.text);
  }
  private failRecording():void{this.markAudioFailed();this.clearWatchdog();this.clearAudio();this.currentLine.set(null);this.completePlayback('error');}
  private speakWithSynthesis(text:string):void{
    const synth=this.window?.speechSynthesis,ctor=this.window?.SpeechSynthesisUtterance;
    if(!text.trim()||!synth||!ctor){this.failSynthesis();return;}
    let utterance:SpeechSynthesisUtterance;
    try{utterance=new ctor(text);}catch{this.failSynthesis();return;}
    utterance.lang='de-DE';utterance.voice=this.germanVoice(synth);this.currentUtterance=utterance;this.started=false;this.queued=false;
    utterance.addEventListener('start',()=>{if(this.currentUtterance!==utterance)return;if(!this.started){this.started=true;this.playbackListener?.('started');}if(this.currentUtterance===utterance)this.watchSynthesis(utterance);});
    utterance.addEventListener('boundary',()=>{if(this.currentUtterance===utterance&&this.started)this.watchSynthesis(utterance);});
    utterance.addEventListener('end',()=>{if(this.currentUtterance===utterance){this.clearWatchdog();this.currentUtterance=null;this.queued=false;this.currentLine.set(null);this.completePlayback('ended');}});
    utterance.addEventListener('error',event=>{if(this.currentUtterance!==utterance)return;if(!this.started&&event.error==='not-allowed')this.markAutoplayBlocked(text);else this.failSynthesis();});
    if(!this.pauseReasons.size)this.startSynthesis(utterance);
  }
  private startSynthesis(utterance:SpeechSynthesisUtterance):void{
    if(this.currentUtterance!==utterance||this.pauseReasons.size)return;
    const synth=this.window?.speechSynthesis;if(!synth){this.failSynthesis();return;}
    this.watchSynthesis(utterance);
    try{if(synth.paused)synth.resume();if(!this.queued){this.queued=true;synth.speak(utterance);}}catch{this.failSynthesis();}
  }
  private watchSynthesis(utterance:SpeechSynthesisUtterance):void{
    this.guard(this.started?Math.max(12000,utterance.text.length*250+10000):8000,()=>{if(this.currentUtterance===utterance)this.failSynthesis();});
  }
  private failSynthesis():void{this.markAudioFailed();this.clearWatchdog();this.clearUtterance();this.currentLine.set(null);this.completePlayback('error');}

  /** Ohne Auswahl nimmt der Browser oft die älteste Systemstimme. `null` überlässt ihm die Wahl. */
  private germanVoice(speechSynthesis: SpeechSynthesis): SpeechSynthesisVoice | null {
    const voices = speechSynthesis
      .getVoices()
      .filter((voice: SpeechSynthesisVoice): boolean => /^de\b/i.test(voice.lang));

    return (
      voices.find((voice: SpeechSynthesisVoice): boolean => NATURAL_VOICE.test(voice.name)) ?? null
    );
  }

  /** Actual natural end or failure, never stop/replacement. Listeners are one-shot. */
  private completePlayback(event: NarrationPlaybackEvent): void {
    const listener = this.playbackListener;
    this.playbackListener = undefined;
    listener?.(event);
  }

  private markAutoplayBlocked(text:string,url?:string):void{
    this.clearWatchdog();this.clearAudio();this.clearUtterance();this.currentLine.set(null);this.pendingText=text;this.pendingAudioUrl=url;this.autoplayBlocked.set(true);this.playbackListener?.('blocked');if(this.autoplayBlocked())this.attachUnlockListener();
  }
  private detachUnlockListener():void{
    const listener=this.unlockListener;if(!listener)return;for(const kind of ['pointerup','click','keydown'])this.document.removeEventListener(kind,listener);this.unlockListener=null;
  }
  private attachUnlockListener():void{
    if(this.unlockListener)return;const listener=()=>{if(!this.pauseReasons.size)this.unlock();};this.unlockListener=listener;
    for(const kind of ['pointerup','click','keydown'])this.document.addEventListener(kind,listener);
  }
  private readSettings(): NarrationSettings {
    let raw:string|null|undefined;try{raw=this.localStorage?.getItem(STORAGE_KEY);}catch{return DEFAULT_SETTINGS;}

    if (raw === null || raw === undefined) {
      return DEFAULT_SETTINGS;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<NarrationSettings>;

      if (
        (parsed.mode !== 'listen' && parsed.mode !== 'read') ||
        typeof parsed.soundOn !== 'boolean'
      ) {
        throw new Error('malformed narration settings');
      }

      return { mode: parsed.mode, soundOn: parsed.soundOn };
    } catch {
      // Ein kaputter Eintrag darf die App nicht blockieren.
      console.warn('Vorlese-Einstellung im Browser-Speicher ist beschädigt, setze zurück.');
      return DEFAULT_SETTINGS;
    }
  }

  private persist(): void {
    try{this.localStorage?.setItem(STORAGE_KEY,JSON.stringify({mode:this.mode(),soundOn:this.soundOn()}));}catch{/* optional storage */}
  }
}
