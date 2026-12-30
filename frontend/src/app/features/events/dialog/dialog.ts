import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';

import { DialogConfig, DialogueLine } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { StagePause } from '../../episode/stage-pause';
import { Icon } from '../../../ui/icon/icon';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { EpisodeRun } from '../../episode/episode-run';
import { StageFigure } from './dialog.types';
import { mayAutoAdvance, visibleSubtitle, VoiceStatus } from './dialog-playback';

const MOTION_STYLE: Record<NonNullable<DialogueLine['motion']>,Readonly<Record<string,string>>> = {
  still: {'--pose':'none'},
  nod: {},
  bright: {'--pose-period':'1.2s','--pose-tilt':'-1.6deg','--pose-rise':'-.13rem'},
  thoughtful: {'--pose-period':'2.5s','--pose-tilt':'-1deg'},
};

/**
 * Eventtyp `dialog`: zwei Figuren reden, eine Zeile nach der anderen. Bühne mit
 * genau zwei Plätzen (`left`/`right`, Critical Rule 3), Textbox als
 * „Weiter"-Fläche.
 *
 * Eine Event-Komponente wie jede andere: Sie bekommt ihre Konfiguration, spielt
 * sie und meldet über `EpisodeRun.finish()` Vollzug. Sie lädt nichts nach,
 * kennt keine Route und schreibt keinen Fortschritt.
 */
@Component({
  selector: 'qst-dialog',
  imports: [ImageSlot, ReadAloudButton, Icon],
  templateUrl: './dialog.html',
  styleUrl: './dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill', '[class.cinematic]': 'cinematic()', '(window:keydown)': 'onKey($event)' },
})
export class Dialog {
  private readonly document = inject(DOCUMENT);
  private readonly content = inject(ContentService);
  protected readonly narration = inject(NarrationService);
  private readonly menu = inject(StagePause);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<DialogConfig>();
  readonly context = input.required<EventContext>();

  private readonly lineIndex = signal(0);
  protected readonly cinematic = computed(() => this.config().presentation === 'cinematic');
  protected readonly modernControls = computed(() => this.cinematic() || this.config().auto_advance === true || this.config().subtitles !== undefined);
  protected readonly cinemaCaption = computed(() => this.cinematic() || this.config().subtitles !== undefined);
  protected readonly auto = linkedSignal(() => this.config().auto_advance === true);
  protected readonly paused = signal(false);
  private readonly hidden = signal(this.document.hidden);
  protected readonly isPaused = computed(() => this.paused() || this.menu.isOpen() || this.hidden());
  protected readonly fullSubtitle = signal(false);
  private readonly voiceStatus = signal<VoiceStatus>('idle');
  private waitingToStart = false;
  private generation = 0;
  private finished = false;
  private readonly prefetched = new Set<string>();

  constructor() {
    this.run.trackInteraction({ lineIndex: this.lineIndex });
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

  protected readonly transition = computed(() => this.currentLine()?.transition ?? 'slide');
  protected readonly subtitleMode = computed(() => visibleSubtitle(
    this.config().subtitles ?? 'full',
    this.voiceStatus() === 'playing' && !this.isSpeaking() ? 'idle' : this.voiceStatus(),
    this.narration.soundOn(), this.isPaused(), this.narration.mode() === 'read', this.fullSubtitle(),
  ));
  protected readonly subtitleText = computed(() => {
    const line=this.currentLine();
    if(!line)return '';
    return this.subtitleMode()==='brief' ? line.subtitle ?? line.text_simple ?? line.text : line.text;
  });
  protected readonly wantsPause = computed(() => !this.isPaused() &&
    ((this.voiceStatus()==='playing' || this.voiceStatus()==='waiting') && this.narration.spokenLine()!==null ||
      (this.auto() && this.voiceStatus()==='ended' && this.narration.soundOn() && this.narration.mode()==='listen')));


  protected previous(): void {
    if (!this.menu.isOpen() && !this.finished && !this.atStart()) this.lineIndex.update(index => index - 1);
  }


  protected readonly isSpeakingRight = computed<boolean>(
    () => this.currentLine()?.position === 'right',
  );

  protected readonly leftFigure = computed<StageFigure | null>(() => this.figureAt('left'));
  protected readonly rightFigure = computed<StageFigure | null>(() => this.figureAt('right'));

  /** Wie viel niedriger als eine normale Figur die sprechende endet; die Sprechblase rückt entsprechend nach. */
  protected readonly bubbleDrop = computed<number>(() => {
    const figure = this.isSpeakingRight() ? this.rightFigure() : this.leftFigure();

    return figure === null ? 0 : Math.min(0.4, Math.max(0, 1 - figure.lift - figure.scale));
  });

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
      if (this.narration.mode()!=='listen' || !this.narration.soundOn()) return;
      if (this.isPaused()) {this.waitingToStart=true;return;}
      this.playVoice(false);
    });
  });

  private readonly autoAdvance = effect(cleanup => {
    const index=this.lineIndex(),line=this.currentLine();
    const canAdvance=mayAutoAdvance(this.auto(),this.voiceStatus(),this.narration.soundOn(),
      this.isPaused(),this.narration.mode()==='listen');
    if (!canAdvance || !line || this.finished) return;
    const time=this.document.defaultView?.setTimeout(()=>{
      if(index===this.lineIndex() && !this.finished && mayAutoAdvance(this.auto(),this.voiceStatus(),
        this.narration.soundOn(),this.isPaused(),this.narration.mode()==='listen')) this.next();
    },line.linger_ms ?? 450);
    cleanup(()=>{if(time!==undefined)this.document.defaultView?.clearTimeout(time);});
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
        if(this.waitingToStart && this.narration.soundOn() && this.narration.mode()==='listen')this.playVoice(false);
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

  private playVoice(assisted:boolean):void {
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
    if(!this.cinematic())return;
    const imageCtor=this.document.defaultView?.Image;
    if(!imageCtor)return;
    for(const line of this.lines().slice(index,index+3)){
      const url=this.content.assetUrl(this.context(),line.sprite);
      if(this.prefetched.has(url))continue;
      this.prefetched.add(url);
      const image=new imageCtor();image.decoding='async';image.src=url;
    }
  }

  private pressedToStart=false;
  protected rememberPlaybackIntent():void {this.pressedToStart=this.narration.autoplayBlocked() || this.voiceStatus()==='blocked';}

  protected togglePlayback():void {
    const start=this.pressedToStart;this.pressedToStart=false;
    if(this.menu.isOpen() || this.hidden() || !this.narration.soundOn() || this.finished)return;
    if(start){if(!this.isSpeaking())this.playVoice(true);return;}
    if(this.paused()){
      this.paused.set(false);
      if(['idle','error','blocked'].includes(this.voiceStatus()) && !this.waitingToStart)this.playVoice(true);
    } else if(this.wantsPause()) this.paused.set(true);
    else this.playVoice(true);
  }

  protected toggleSubtitle():void {
    this.fullSubtitle.update(value=>!value);
  }

  protected toggleAuto():void {
    this.auto.update(value=>!value);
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

  /** Wer auf einem Platz steht: die zuletzt gespielte Zeile dieser Seite belegt ihn. */
  private figureAt(position: DialogueLine['position']): StageFigure | null {
    const lines = this.lines();

    let index=this.lineIndex();
    while(index>=0 && lines[index]?.position!==position)index--;
    // Cinematic staging brings the other speaking figure on screen before
    // their first utterance. Classic retains its original reveal behavior.
    if(index<0 && this.cinematic())index=lines.findIndex(line=>line.position===position);
    if(index>=0) {
      const line = lines[index];
      if (line !== undefined && line.position === position) {
        // Darstellungswerte der Figur: die jüngste Angabe auf diesem Platz gewinnt.
        const own = lines.slice(0, index + 1).filter((other) => other.position === position && other.name === line.name).reverse();
        const latest = <K extends 'sprite_scale' | 'flip_x' | 'offset_x' | 'offset_y'>(key: K): DialogueLine[K] =>
          own.find((other) => other[key] !== undefined)?.[key];

        return {
          name: line.name,
          sprite: line.sprite,
          spriteUrl: this.content.assetUrl(this.context(), line.sprite),
          scale: latest('sprite_scale') ?? 1,
          isFlipped: latest('flip_x') ?? false,
          shift: `${latest('offset_x') ?? 0}%`,
          lift: (latest('offset_y') ?? 0) / 100,
          motion: MOTION_STYLE[line.motion ?? 'nod'],
        };
      }
    }

    return null;
  }
}
