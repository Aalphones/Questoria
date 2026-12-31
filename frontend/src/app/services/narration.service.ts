import { DOCUMENT } from '@angular/common';
import { Service, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import type { Hearing, HearingMode } from '../models/learning.types';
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
  private readonly localStorage = this.window?.localStorage;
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
  private unlockListenerAttached = false;
  private playbackListener: ((event: NarrationPlaybackEvent) => void) | undefined;

  /** Was seit Beginn der laufenden Aufgabe zu hören war, für das Lernprotokoll. */
  private wasReadAloud = false;
  private wasAssisted = false;
  private hasAudioFailed = false;

  constructor() {
    // Chrome lädt die Stimmenliste erst nach der ersten Abfrage.
    this.window?.speechSynthesis?.getVoices();
    inject(AuthService)
      .sessionChanged$.pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.stop();
      });
  }

  startTask(): void {
    this.wasReadAloud = this.mode() === 'listen';
    this.wasAssisted = false;
    this.hasAudioFailed = false;
  }

  /** Merkt sich die betretene Welt und ob sie „alles hörbar“ verlangt. */
  activateWorld(worldId: string, spokenEverything: boolean): void {
    this.activeWorldId = worldId;
    this.spokenEverything.set(spokenEverything);
    this.spokenStarted.set(spokenEverything && this.readSpokenStarted(worldId));
  }

  /** Verlässt die Welt: außerhalb gilt wieder die gewohnte Knopfgröße. */
  leaveWorld(): void {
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
      this.localStorage?.setItem(`${STORAGE_KEY}.spoken.${worldId}`, '1');
    }
    this.spokenStarted.set(true);
    this.unlock();
  }

  /** Spielt eine neue Zeile oder Aufgabenanweisung von allein an. */
  autoSpeaks(): boolean {
    if (!this.soundOn()) {
      return false;
    }

    return this.mode() === 'listen' || (this.spokenEverything() && this.spokenStarted());
  }

  private readSpokenStarted(worldId: string): boolean {
    return this.localStorage?.getItem(`${STORAGE_KEY}.spoken.${worldId}`) === '1';
  }

  /** Jemand lässt sich etwas vorlesen, das im Lesemodus sonst still bliebe. */
  markAssisted(): void {
    this.wasAssisted = true;
  }

  taskHearing(): Hearing {
    let mode: HearingMode = 'read';

    if (this.wasReadAloud) {
      mode = 'heard';
    } else if (this.wasAssisted) {
      mode = 'assisted';
    }

    return { mode, audioFailed: this.hasAudioFailed };
  }

  setMode(mode: ReadingMode): void {
    if (mode === 'listen') {
      this.wasReadAloud = true;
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
    if(!this.soundOn()||!audioUrl){this.hasAudioFailed=true;listener('error');return;}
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

  pause(): void {
    this.currentAudio?.pause();
    if (this.currentUtterance !== null) this.window?.speechSynthesis?.pause();
  }

  resume(): void {
    if (!this.soundOn()) return;
    if (this.currentAudio !== null) {
      const current = this.currentAudio;
      void current.play().catch(() => {
        if (this.currentAudio !== current) return;
        const line = this.currentLine();
        if (line) {if(this.recordingOnly)this.failRecording();else this.markAutoplayBlocked(line.text, line.audioUrl);}
      });
    }
    if (this.currentUtterance !== null) this.window?.speechSynthesis?.resume();
  }

  stop(): void {
    const audio = this.currentAudio;
    this.currentAudio = null;
    this.recordingOnly=false;this.recordingRate=1;
    this.currentUtterance = null;
    this.playbackListener = undefined;
    this.currentLine.set(null);
    this.pendingText = null;
    this.pendingAudioUrl = undefined;
    this.autoplayBlocked.set(false);

    if (audio !== null) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }

    this.window?.speechSynthesis?.cancel();
  }

  unlock(): void {
    this.autoplayBlocked.set(false);

    const text = this.pendingText;
    const audioUrl = this.pendingAudioUrl;
    const listener = this.playbackListener;
    this.pendingText = null;
    this.pendingAudioUrl = undefined;

    if (text !== null) {
      this.speak(text, audioUrl, listener);
    }
  }

  // Meldungen einer abgelösten Aufnahme oder Stimme kommen verspätet an und dürfen die neue Zeile
  // nicht beenden, deshalb prüft jeder Zuhörer unten, ob sie noch die laufende ist.
  private playAudio(text: string, audioUrl: string, attempt = 0): void {
    const audioCtor = this.window?.Audio;

    if (!audioCtor) {
      if(this.recordingOnly){this.failRecording();return;}
      this.speakWithSynthesis(text);
      return;
    }

    const audio = new audioCtor(audioUrl);
    this.currentAudio = audio;
    audio.playbackRate=this.recordingRate;
    audio.addEventListener('playing', () => {
      if (this.currentAudio === audio) this.playbackListener?.('started');
    });
    audio.addEventListener('ended', () => {
      if (this.currentAudio === audio) {
        this.currentLine.set(null);
        this.completePlayback('ended');
      }
    });
    audio.addEventListener('error', () => {
      if (this.currentAudio !== audio) return;
      if(this.recordingOnly){this.preview.report('media_missing',this.preview.assetOf(audioUrl));this.failRecording();return;}
      // Nur in Welten mit „alles hörbar“: einmal neu laden, danach übernimmt die Computerstimme.
      if (this.spokenEverything()) {
        if (attempt === 0) {
          audio.pause();
          audio.removeAttribute('src');
          this.currentAudio = null;
          this.playAudio(text, audioUrl, 1);
          return;
        }
        this.currentAudio = null;
        this.hasAudioFailed = true;
        this.preview.report('media_missing', this.preview.assetOf(audioUrl));
        this.speakWithSynthesis(text);
        return;
      }
      if (this.currentAudio === audio) {
        this.currentLine.set(null);
        this.hasAudioFailed = true;
        this.preview.report('media_missing', this.preview.assetOf(audioUrl));
        this.completePlayback('error');
      }
    });
    audio.play().catch(() => {
      if (this.currentAudio === audio && this.currentLine() !== null) {
        if(this.recordingOnly)this.failRecording();else this.markAutoplayBlocked(text, audioUrl);
      }
    });
  }

  private failRecording():void {
    this.hasAudioFailed=true;
    const audio=this.currentAudio;this.currentAudio=null;
    audio?.pause();audio?.removeAttribute('src');audio?.load();this.currentLine.set(null);this.completePlayback('error');
  }

  private speakWithSynthesis(text: string): void {
    const speechSynthesis = this.window?.speechSynthesis;
    const utteranceCtor = this.window?.SpeechSynthesisUtterance;

    if (!speechSynthesis || !utteranceCtor) {
      this.markAutoplayBlocked(text);
      return;
    }

    const utterance = new utteranceCtor(text);
    utterance.lang = 'de-DE';
    utterance.voice = this.germanVoice(speechSynthesis);
    this.currentUtterance = utterance;
    const finish = (event: NarrationPlaybackEvent): void => {
      if (this.currentUtterance === utterance) {
        this.currentUtterance = null;
        this.currentLine.set(null);
        this.completePlayback(event);
      }
    };
    utterance.addEventListener('start', () => {
      if (this.currentUtterance === utterance) this.playbackListener?.('started');
    });
    utterance.addEventListener('end', () => finish('ended'));
    utterance.addEventListener('error', () => finish('error'));
    if (speechSynthesis.paused) speechSynthesis.resume();
    speechSynthesis.speak(utterance);

    if (!speechSynthesis.speaking) {
      this.markAutoplayBlocked(text);
    }
  }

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

  private markAutoplayBlocked(text: string, audioUrl?: string): void {
    this.currentLine.set(null);
    this.pendingText = text;
    this.pendingAudioUrl = audioUrl;
    this.autoplayBlocked.set(true);
    this.playbackListener?.('blocked');
    this.attachUnlockListener();
  }

  private attachUnlockListener(): void {
    if (this.unlockListenerAttached) {
      return;
    }

    this.unlockListenerAttached = true;

    const handleUnlock = (): void => {
      this.document.removeEventListener('pointerdown', handleUnlock);
      this.document.removeEventListener('keydown', handleUnlock);
      this.unlockListenerAttached = false;
      this.unlock();
    };

    this.document.addEventListener('pointerdown', handleUnlock, { once: true });
    this.document.addEventListener('keydown', handleUnlock, { once: true });
  }

  private readSettings(): NarrationSettings {
    const raw = this.localStorage?.getItem(STORAGE_KEY);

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
    this.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({ mode: this.mode(), soundOn: this.soundOn() }),
    );
  }
}
