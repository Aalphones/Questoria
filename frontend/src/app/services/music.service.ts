import { DOCUMENT } from '@angular/common';
import {
  DestroyRef,
  Service,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';

import { Episode } from '../models/content.types';
import { AudioOutputService } from './audio-output.service';
import { ContentService } from './content.service';
import { DraftPreviewService } from './draft-preview.service';
import { PlayingMission, trackOf } from './music.rules';
import { NarrationService } from './narration.service';
import { RouteSceneService } from './route-scene.service';

const STORAGE_KEY = 'questoria.music.v1';
const CROSSFADE_SECONDS = 1.5;
/** Anteil der Lautstärke, solange vorgelesen wird. */
const SPEAKING_LEVEL = 0.25;
const DUCK_SECONDS = 0.3;

/** Eines der zwei Abspielgeräte; beim Wechsel blendet eines aus, während das andere einblendet. */
interface Deck {
  readonly audio: HTMLAudioElement;
  readonly gain: GainNode;
  url: string | null;
  /** Ziel der laufenden Blende. */
  level: 0 | 1;
  pauseTimer: ReturnType<typeof setTimeout> | undefined;
}

interface Player {
  readonly context: AudioContext;
  readonly duck: GainNode;
  active: Deck;
  idle: Deck;
}

/**
 * Hintergrundmusik der Welt: ein Stück zur Zeit, in Endlosschleife, beim Wechsel der Route weich
 * übergeblendet. Vor der ersten Berührung lädt und spielt nichts.
 */
@Service()
export class MusicService {
  private readonly document = inject(DOCUMENT);
  private readonly localStorage = this.document.defaultView?.localStorage;
  private readonly output = inject(AudioOutputService);
  private readonly scene = inject(RouteSceneService);
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly preview = inject(DraftPreviewService);

  private readonly isOn = signal(this.localStorage?.getItem(STORAGE_KEY) !== 'off');
  /** Der Schalter „Musik“ dieses Geräts. */
  readonly musicOn = this.isOn.asReadonly();

  private readonly mission = signal<PlayingMission | null>(null);
  private readonly cinematic = signal<{ url: string | null; volume: number; paused: boolean } | null>(null);
  private readonly playbackOwners=signal(0);
  /** A personal recording owns audible playback until its caller releases
   * the lease. Stop both soundtrack decks immediately, not a long fade. */
  suspendForPlayback():()=>void {
    this.playbackOwners.update(n=>n+1);
    const player=this.player;
    if(player){
      for(const deck of [player.active,player.idle]){
        clearTimeout(deck.pauseTimer);deck.level=0;
        deck.gain.gain.cancelScheduledValues(player.context.currentTime);
        deck.gain.gain.setValueAtTime(0,player.context.currentTime);
        deck.audio.pause();
      }
    }
    let released=false;
    return ()=>{if(!released){released=true;this.playbackOwners.update(n=>Math.max(0,n-1));}};
  }

  /** A story owns the music bus only while it is active. No second track can overlap. */
  enterCinematic(url: string | null, volume: number): void {
    this.cinematic.set({url, volume: Math.max(0, Math.min(1, volume)), paused:false});
  }
  pauseCinematic(paused: boolean): void {
    this.cinematic.update(value => value ? {...value, paused} : null);
  }
  leaveCinematic(): void { this.cinematic.set(null); }
  private readonly wantedUrl = computed<string | null | undefined>(() => {
    const world = this.scene.world();
    const route = this.scene.leaf();
    if (world === null || route === null) return null;
    const track = trackOf(world, route, this.mission());

    return typeof track === 'string' ? this.content.assetUrl(world, track) : track;
  });
  private readonly url = linkedSignal<string | null | undefined, string | null>({
    source: this.wantedUrl,
    computation: (wanted, previous) => (wanted === undefined ? (previous?.value ?? null) : wanted),
  });
  private readonly target = computed(() =>
    this.playbackOwners()===0 && this.narration.soundOn() && this.isOn() ? (this.cinematic() ? this.cinematic()?.url ?? null : this.url()) : null,
  );

  private player: Player | null = null;

  constructor() {
    this.output.onGesture((context) => {
      this.player ??= this.createPlayer(context);
      // Noch in der Berührung: Hat der Browser das Abspielen bisher gesperrt, klappt es jetzt.
      if (this.player !== null) this.apply(this.target());
    });

    effect(() => {
      const url = this.target();
      untracked(() => this.apply(url));
    });
    effect(() => {
      const isSpeaking = this.narration.spokenLine() !== null;
      const cinematic = this.cinematic();
      untracked(() => {
        if (this.player === null) return;
        const { context, duck } = this.player;
        ramp(context, duck.gain, (isSpeaking ? SPEAKING_LEVEL : 1)*(cinematic?.volume ?? 1), DUCK_SECONDS);
        this.followVisibility();
      });
    });

    const followVisibility = (): void => this.followVisibility();
    this.document.addEventListener('visibilitychange', followVisibility);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', followVisibility);
    });
  }

  toggle(): void {
    this.isOn.update((isOn) => !isOn);
    this.localStorage?.setItem(STORAGE_KEY, this.isOn() ? 'on' : 'off');
  }

  /** Die Mission auf der Bühne kann eigene Musik mitbringen. */
  enterMission(releaseId: string, episode: Episode): void {
    this.mission.set({ releaseId, episode });
  }

  private apply(url: string | null): void {
    const player = this.player;
    if (player === null) return;

    if (url === null) {
      this.fadeOut(player, player.active);
      return;
    }
    if (player.active.url !== url) {
      const previous = player.active;
      const next = player.idle;
      // Läuft das Stück dort noch aus, kommt es von derselben Stelle zurück.
      if (next.url !== url) this.load(player, next, url);
      player.active = next;
      player.idle = previous;
      this.fadeOut(player, previous);
    }
    this.fadeIn(player, player.active);
  }

  private load(player: Player, deck: Deck, url: string): void {
    clearTimeout(deck.pauseTimer);
    deck.gain.gain.cancelScheduledValues(player.context.currentTime);
    deck.gain.gain.setValueAtTime(0, player.context.currentTime);
    deck.level = 0;
    deck.url = url;
    deck.audio.src = url;
  }

  private fadeIn(player: Player, deck: Deck): void {
    clearTimeout(deck.pauseTimer);
    if (deck.level !== 1) {
      deck.level = 1;
      ramp(player.context, deck.gain.gain, 1, CROSSFADE_SECONDS);
    }
    if (this.document.visibilityState !== 'hidden' && !this.cinematic()?.paused) this.play(deck);
  }

  private fadeOut(player: Player, deck: Deck): void {
    if (deck.level === 0) return;
    deck.level = 0;
    ramp(player.context, deck.gain.gain, 0, CROSSFADE_SECONDS);
    clearTimeout(deck.pauseTimer);
    deck.pauseTimer = setTimeout(() => deck.audio.pause(), CROSSFADE_SECONDS * 1000);
  }

  private play(deck: Deck): void {
    if (deck.audio.paused) {
      // Sperrt der Browser das Abspielen, versucht es die nächste Berührung erneut.
      void deck.audio.play()?.catch(() => undefined);
    }
  }

  private followVisibility(): void {
    const player = this.player;
    if (player === null) return;

    if (this.document.visibilityState === 'hidden' || this.cinematic()?.paused) {
      for (const deck of [player.active, player.idle]) deck.audio.pause();
    } else if (this.target() !== null) {
      this.apply(this.target());
    }
  }

  private createPlayer(context: AudioContext): Player | null {
    const audioCtor = this.document.defaultView?.Audio;
    if (audioCtor === undefined) return null;

    const duck = context.createGain();
    duck.gain.value = (this.narration.spokenLine() === null ? 1 : SPEAKING_LEVEL)*(this.cinematic()?.volume ?? 1);
    duck.connect(context.destination);
    // Die Lautstärke läuft über Web Audio, weil iOS `audio.volume` nicht beachtet.
    const createDeck = (): Deck => {
      const audio = new audioCtor();
      audio.loop = true;
      const gain = context.createGain();
      gain.gain.value = 0;
      context.createMediaElementSource(audio).connect(gain).connect(duck);
      const deck: Deck = { audio, gain, url: null, level: 0, pauseTimer: undefined };
      audio.addEventListener('error', () => {
        if (deck.url !== null) {
          this.preview.report('media_missing', this.preview.assetOf(deck.url));
        }
      });
      // Schaltet auf iOS jedes Gerät einzeln für spätere Wechsel frei.
      audio.load();
      return deck;
    };

    return { context, duck, active: createDeck(), idle: createDeck() };
  }
}

function ramp(context: AudioContext, level: AudioParam, value: number, seconds: number): void {
  const now = context.currentTime;
  level.cancelScheduledValues(now);
  level.setValueAtTime(level.value, now);
  level.linearRampToValueAtTime(value, now + seconds);
}
