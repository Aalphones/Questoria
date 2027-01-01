import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DestroyRef, Service, effect, inject, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { SoundEvent } from '../models/content.types';
import { AudioOutputService } from './audio-output.service';
import { ContentService } from './content.service';
import { DraftPreviewService } from './draft-preview.service';
import { NarrationService } from './narration.service';
import {materialTimbre,type PhysicsCue} from './physics/contact-feedback';
import { RouteSceneService } from './route-scene.service';
import { MusicSession } from './music-session';

const PITCHES_HZ = [262, 294, 330, 392, 440] as const;
const TONE_SECONDS = 0.25;
const FADE_SECONDS = 0.04;
const PEAK_GAIN = 0.25;
/** Ersatztöne für die Ereignisse, die auch ohne Datei der Welt zu hören sein müssen. */
const FALLBACK_HZ: Readonly<Partial<Record<SoundEvent, number>>> = {
  collect: 880,
  gate_right: 660,
  gate_wrong: 196,
  mission_done: 523,
};
const FALLBACK_SECONDS = 0.12;
const MAX_VOICES = 4;
const REPEAT_GAP_MS = 60;
/** Ein Geräusch, das erst nach dieser Zeit geladen ist, passt nicht mehr zum Ereignis. */
const LATE_LIMIT_MS = 300;
const SPEAKING_LEVEL = 0.5;
const BUTTONS = 'qst-main-button, qst-round-button';

/**
 * Spielgeräusche: die Dateien der Welt aus `world.sounds`, sonst kurze, im Browser erzeugte Töne.
 * Vor der ersten Berührung und bei ausgeschaltetem Ton bleibt es still.
 */
export interface DynamicSoundVoice { update(rate:number,level:number):void; stop():void; readonly ended:boolean }

@Service()
export class GameSound {
  private readonly document = inject(DOCUMENT);
  private readonly http = inject(HttpClient);
  private readonly output = inject(AudioOutputService);
  private readonly scene = inject(RouteSceneService);
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly preview = inject(DraftPreviewService);
  /** Klingende Stimmen mit ihrem Ausgang, die älteste zuerst. */
  private readonly dynamicVoices = new Set<DynamicSoundVoice>();
  private readonly musicSessions = new Set<MusicSession>();
  private readonly contactRequested = new Set<string>();
  private readonly voices = new Map<AudioScheduledSourceNode, AudioNode>();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();
  private readonly lastPlayedMs = new Map<SoundEvent, number>();
  private master: GainNode | null = null;

  constructor() {
    const tap = (event: Event): void => {
      if ((event.target as Element | null)?.closest?.(BUTTONS)) this.play('tap');
    };
    this.document.addEventListener('click', tap, { capture: true });
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('click', tap, { capture: true });
    });

    effect(() => {
      if (!this.narration.soundOn()) untracked(() => this.stop());
    });
    effect(() => {
      const level = this.speakingLevel();
      untracked(() => {
        this.master?.gain.setTargetAtTime(level, this.master.context.currentTime, FADE_SECONDS);
      });
    });
    // Die Geräusche der Welt vorab laden, damit das erste nicht zu spät kommt.
    effect(() => {
      const context = this.output.running();
      const world = this.scene.world();
      if (context === null || world === null || !this.narration.soundOn()) return;
      untracked(() => {
        for (const assetId of Object.values(world.sounds ?? {})) {
          const url = this.content.assetUrl(world, assetId);
          if (!this.buffers.has(url)) void this.load(context, url);
        }
      });
    });
  }

  play(event: SoundEvent): void {
    const context = this.output.running();
    if (context === null || !this.narration.soundOn()) return;
    const requestedMs = performance.now();
    if (requestedMs - (this.lastPlayedMs.get(event) ?? -REPEAT_GAP_MS) < REPEAT_GAP_MS) return;
    this.lastPlayedMs.set(event, requestedMs);

    const world = this.scene.world();
    const assetId = world?.sounds?.[event];
    if (world === null || assetId === undefined) {
      const pitch = FALLBACK_HZ[event];
      if (pitch !== undefined) this.beep(context, pitch, FALLBACK_SECONDS);
      return;
    }

    const url = this.content.assetUrl(world, assetId);
    const buffer = this.buffers.get(url);
    if (buffer !== undefined) {
      this.playBuffer(context, buffer);
      return;
    }
    void this.load(context, url).then((loaded) => {
      const isLate = performance.now() - requestedMs > LATE_LIMIT_MS;
      if (loaded !== null && !isLate && this.narration.soundOn()) this.playBuffer(context, loaded);
    });
  }

  preload(url: string): void {
    const context = this.output.running();
    if (context !== null && this.narration.soundOn() && !this.buffers.has(url)) void this.load(context, url);
  }

  /** Klang einer Bilderfolge. Die Rückgabe hält ihn an, auch wenn er noch lädt. */
  playFile(url: string, waitForLoad = false): () => void {
    const context = this.output.running();
    if (context === null || !this.narration.soundOn()) return () => undefined;
    const requestedMs = performance.now();
    let isStopped = false;
    let source: AudioScheduledSourceNode | null = null;
    const start = (buffer: AudioBuffer | null): void => {
      const isLate = performance.now() - requestedMs > LATE_LIMIT_MS;
      if (buffer !== null && (!isLate || waitForLoad) && !isStopped && this.narration.soundOn()) {
        source = this.playBuffer(context, buffer);
      }
    };
    const loaded = this.buffers.get(url);
    if (loaded === undefined) void this.load(context, url).then(start);
    else start(loaded);

    return () => {
      isStopped = true;
      if (source !== null && this.voices.has(source)) this.end(source);
    };
  }

  /** @param step Tonhöhe von 0 (tief) bis 4 (hoch) */
  tone(step: number): void {
    const pitch = PITCHES_HZ[step];
    const context = this.output.running();
    if (!this.narration.soundOn() || pitch === undefined || context === null) return;
    this.beep(context, pitch, TONE_SECONDS);
  }

  /** A cancellable authored SFX voice with continuously adjustable pitch and gain.
   * Start only if its owner still owns the request after decoding. */
  async dynamicVoice(url:string,loop:boolean,rate:number,level:number,valid:()=>boolean,maxSeconds?:number):Promise<DynamicSoundVoice|null>{
    const context=this.output.running();
    if(!context||!this.narration.soundOn()||!valid())return null;
    const buffer=this.buffers.get(url)??await this.load(context,url);
    if(!buffer||this.output.running()!==context||!this.narration.soundOn()||!valid())return null;
    return this.startDynamicBuffer(context,buffer,loop,rate,level,maxSeconds);
  }
  /** Short, non-musical contact transient: same mixer, volume, and voice cap. */
  async physicsVoice(cue:PhysicsCue,url:string|undefined,valid:()=>boolean):Promise<DynamicSoundVoice|null>{
    const motion=cue.kind==='slide'||cue.kind==='roll'||cue.kind==='joint';
    if(url&&this.buffers.has(url)){const voice=await this.dynamicVoice(url,false,cue.rate,cue.gain,valid,motion?.28:.65);if(voice)return voice;}
    else if(url&&!this.contactRequested.has(url)&&this.contactRequested.size<128){this.contactRequested.add(url);this.preload(url);}
    const context=this.output.running();
    if(!context||!this.narration.soundOn()||!valid())return null;
    const mat=materialTimbre(cue.material), duration=motion?.19:mat.decay;
    const buffer=context.createBuffer(1,Math.max(1,Math.floor(context.sampleRate*duration)),context.sampleRate), data=buffer.getChannelData(0);
    let seed=0x5a17,filtered=0;
    const mix=1-Math.exp(-2*Math.PI*mat.frequency/context.sampleRate);
    for(let i=0;i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      const noise=(seed>>>0)/2147483648-1;filtered+=mix*(noise-filtered);
      const t=i/data.length,envelope=Math.min(1,t*35)*Math.exp(-t*(motion?3.5:6.5));
      data[i]=filtered*envelope*.8;
    }
    return this.startDynamicBuffer(context,buffer,false,cue.rate,cue.gain);
  }
  private startDynamicBuffer(context:AudioContext,buffer:AudioBuffer,loop:boolean,rate:number,level:number,maxSeconds?:number):DynamicSoundVoice|null{
    const source=context.createBufferSource(), gain=context.createGain();
    source.buffer=buffer;source.loop=loop;
    source.playbackRate.value=rate;gain.gain.value=0;
    if(this.master===null){this.master=context.createGain();this.master.gain.value=this.speakingLevel();this.master.connect(context.destination);}
    source.connect(gain);gain.connect(this.master);
    let ended=false;
    const finish=()=>{if(ended)return;ended=true;source.disconnect();gain.disconnect();this.dynamicVoices.delete(voice);};
    const voice:DynamicSoundVoice={
      get ended(){return ended;},
      update:(r,g)=>{if(!ended){const now=context.currentTime;source.playbackRate.setTargetAtTime(r,now,.045);gain.gain.setTargetAtTime(g,now,.045);}},
      stop:()=>{if(!ended){try{source.stop();}catch{/* already ended */}finish();}},
    };
    source.addEventListener('ended',finish,{once:true});
    while(this.dynamicVoices.size>=8)this.dynamicVoices.values().next().value?.stop();
    this.dynamicVoices.add(voice);
    try{
      source.start();voice.update(rate,level);
      if(!loop&&maxSeconds!==undefined&&buffer.duration/rate>maxSeconds){
        gain.gain.setTargetAtTime(0,context.currentTime+Math.max(0,maxSeconds-.105),.025);source.stop(context.currentTime+maxSeconds);
      }
    }catch{voice.stop();return null;}
    return voice;
  }
  /** Music studio is scoped to the current event, sharing the existing master and decoded cache. */
  musicSession(): MusicSession|null {
    const context=this.output.running();
    if(!context||!this.narration.soundOn())return null;
    if(this.master===null){this.master=context.createGain();this.master.gain.value=this.speakingLevel();this.master.connect(context.destination);}
    const session=new MusicSession(context,this.master,url=>this.buffers.has(url)?Promise.resolve(this.buffers.get(url)!):this.load(context,url,false),()=>this.output.running()===context&&this.narration.soundOn(),()=>this.musicSessions.delete(session));
    this.musicSessions.add(session);return session;
  }

  stop(): void {
    for(const session of [...this.musicSessions])session.stop();
    for(const voice of [...this.dynamicVoices])voice.stop();
    for (const source of [...this.voices.keys()]) this.end(source);
  }

  private beep(context: AudioContext, pitch: number, seconds: number): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    const end = start + seconds;
    oscillator.frequency.value = pitch;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(PEAK_GAIN, start + FADE_SECONDS);
    gain.gain.setValueAtTime(PEAK_GAIN, end - FADE_SECONDS);
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(gain);
    this.start(context, oscillator, gain);
    oscillator.stop(end);
  }

  private playBuffer(context: AudioContext, buffer: AudioBuffer): AudioScheduledSourceNode {
    const source = context.createBufferSource();
    source.buffer = buffer;
    this.start(context, source, source);

    return source;
  }

  private start(context: AudioContext, source: AudioScheduledSourceNode, output: AudioNode): void {
    const surplus = Math.max(0, this.voices.size - MAX_VOICES + 1);
    for (const oldest of [...this.voices.keys()].slice(0, surplus)) this.end(oldest);
    if (this.master === null) {
      this.master = context.createGain();
      this.master.gain.value = this.speakingLevel();
      this.master.connect(context.destination);
    }
    output.connect(this.master);
    this.voices.set(source, output);
    source.addEventListener('ended', () => {
      output.disconnect();
      this.voices.delete(source);
    });
    source.start();
  }

  private end(source: AudioScheduledSourceNode): void {
    source.stop();
    this.voices.get(source)?.disconnect();
    this.voices.delete(source);
  }

  private speakingLevel(): number {
    return this.narration.spokenLine() === null ? 1 : SPEAKING_LEVEL;
  }

  private load(context: AudioContext, url: string, cache = true): Promise<AudioBuffer | null> {
    const pending =
      this.loading.get(url) ??
      firstValueFrom(this.http.get(url, { responseType: 'arraybuffer' }))
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => {
          if(cache)this.buffers.set(url, buffer);
          return buffer;
        })
        .catch(() => {
          this.preview.report('media_missing', this.preview.assetOf(url));
          return null;
        })
        .finally(() => this.loading.delete(url));
    this.loading.set(url, pending);

    return pending;
  }
}
