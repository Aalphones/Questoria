import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { InputModeService } from '../../../services/input-mode.service';
import { BoardNavigation } from '../assembly/board-navigation';
import { StagePause } from '../../episode/stage-pause';
import { pulseHaptic } from '../../../services/haptics';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  OnInit,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { PokemonCatchConfig, PokemonCatchTarget } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { seededRandom, shuffle } from '../../../services/variation';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { EpisodeRun } from '../../episode/episode-run';
import {
  ARC_SHARE,
  DWELL_JITTER_SHARE,
  DWELL_MS,
  EASY_FROM_THROW,
  FLIGHT_PIXELS_PER_SECOND,
  Flick,
  FlickSample,
  GUARANTEED_FROM_THROW,
  HIT_TOLERANCE_SHARE,
  INTRO_VISIBLE_MS,
  MAX_FLIGHT_MS,
  RETURN_MS,
  TARGET_SLOTS,
  TargetSlot,
  ThrowState,
  landingQuality,
  catchRingScale,
  estimateFlick,
} from './pokemon-catch.types';

/**
 * Eventtyp `pokemon_catch`: der Wurf, das erste Franchise-Spiel (Plan
 * `docs/planning/2026-08-19_pokeball-fangen/`). Ein Story-Event ohne
 * Bewertung (`kind: 'story'`) — es kann nicht schiefgehen (README
 * „Entschieden vor dem Bauen" 2+3).
 *
 * Gespielt wird mit dem Finger, nicht mit einem Knopf — nach dem Vorbild von
 * Pokémon GO und Let's Go:
 *
 * - Der Ball liegt unten und wird angefasst.
 * - Die **Richtung** des Wischers bestimmt, wohin er fliegt, sein **Schwung**
 *   wie weit. Zu kurz heißt: er fällt davor zu Boden. Zu weit: er fliegt drüber.
 * - Das Ziel läuft nicht durch, es steht auf einem von drei Plätzen und springt
 *   alle paar Sekunden auf einen anderen.
 *
 * Ob das ein Treffer war, wird am Ende der Flugbahn **gemessen** und nicht aus
 * der Zeit nachgerechnet — sonst zeigt ein stotterndes Gerät einen Treffer,
 * den die Rechnung als Fehlwurf zählt.
 *
 * Der beschriftete Knopf darunter bleibt der Weg über die Tastatur: er wirft
 * mit Zielhilfe genau dorthin, wo das Ziel gerade steht.
 */
@Component({
  selector: 'qst-pokemon-catch',
  imports: [ImageSlot, ReadAloudButton, SolvedTransition],
  templateUrl: './pokemon-catch.html',
  host: { class: 'episode-stage-fill', '[class.catch-suspended]': 'suspended()' },
  styleUrl: './pokemon-catch.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PokemonCatch implements OnInit {
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish();
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly pause = inject(StagePause,{optional:true});
  protected readonly inputMode = inject(InputModeService);
  private readonly unfocused = signal(false);
  protected readonly suspended = computed(() => !!this.pause?.isOpen() || this.unfocused());
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly config = input.required<PokemonCatchConfig>();
  readonly context = input.required<EventContext>();

  private readonly stageElement = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly targetElement = viewChild<ElementRef<HTMLElement>>('target');
  private readonly ballElement = viewChild<ElementRef<HTMLElement>>('ball');
  private readonly aimTrail = viewChild<ElementRef<SVGPathElement>>('aimTrail');
  private readonly aimPoint = viewChild<ElementRef<SVGCircleElement>>('aimPoint');
  private readonly aimOverlay = viewChild<ElementRef<SVGSVGElement>>('aimOverlay');

  /**
   * Das gezogene Ziel — einmal beim Öffnen bestimmt über dieselbe Mischung
   * wie bei `multiple_choice` (README-Checkliste „Ziel-Auswahl über die
   * vorhandene Mischung"). Bewusst `linkedSignal` statt `computed`: ein
   * Neuzeichnen darf das Ziel nicht neu ziehen.
   */
  private readonly target = linkedSignal<
    { readonly config: PokemonCatchConfig; readonly seed: number },
    PokemonCatchTarget
  >({
    source: () => ({ config: this.config(), seed: this.run.eventSeed() ?? 0 }),
    computation: ({ config, seed }) => {
      const order = shuffle(config.targets, seededRandom(seed));

      return order[0];
    },
  });

  /**
   * Einmal beim Öffnen gelesen. Ein Kind schaltet die Bewegungsreduktion des
   * Geräts nicht mitten im Wurf um — ein Beobachter dafür wäre Aufwand ohne
   * Fall dahinter.
   */
  private readonly reducedMotion = signal<boolean>(
    this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches === true,
  );

  private readonly throwState = signal<ThrowState>('bereit');
  private readonly throwCount = signal(0);
  protected readonly missed = signal(false);
  /** Der Wischer war zu zaghaft — das kostet keinen Ball, nur einen Hinweis. */
  protected readonly weakFlick = signal(false);
  /** Auf welchem der drei Plätze das Ziel gerade steht. */
  protected readonly targetSlot = signal<TargetSlot>('mitte');
  protected readonly hopping = signal(false);
  /** Die Ansage steht nur die ersten Sekunden — danach ist die Bühne frei. */
  protected readonly introVisible = signal(true);
  /** Die Fangsequenz ist durchgelaufen — erst dann steht der Name da. */
  protected readonly celebrated = signal(false);
  protected readonly quality = signal<'Volltreffer' | 'Treffer' | 'Gefangen' | null>(null);
  protected readonly assisted = computed(() => this.throwCount() >= EASY_FROM_THROW - 1);
  /** Das Blink-Bild fehlt oder lädt nicht: dann blinkt es eben nicht. */
  private readonly blinkFailed = signal(false);

  /** Der laufende Zeiger und seine Messpunkte — bewusst kein Signal: kein Bild hängt daran. */
  private activePointerId: number | null = null;
  private isTouchThrow = false;
  private pointerStart: FlickSample = { x: 0, y: 0, time: 0 };
  private dragOffset: { x: number; y: number } = { x: 0, y: 0 };
  private flickSamples: FlickSample[] = [];
  private returnTimer: number | null = null;
  private hopTimer: number | null = null;
  private hopMotionTimer: number | null = null;
  private introTimer: number | null = null;
  private flightTimer: number | null = null;
  private catchTimer: number | null = null;
  private flightDuration = 0;
  private aimOrigin = { x: 0, y: 0 };
  private ringFrame: number | null = null;
  private ringScale = 1;
  private ringStarted = 0;

  protected readonly targetName = computed<string>(() => this.target().name);

  protected readonly targetSpriteUrl = computed<string>(() =>
    this.content.assetUrl(this.context(), this.target().sprite),
  );

  protected readonly ballUrl = computed<string>(() =>
    this.content.assetUrl(this.context(), this.config().ball),
  );

  protected readonly blinkUrl = computed<string | null>(() => {
    const blink = this.config().ball_blink;

    if (blink === undefined || this.blinkFailed()) {
      return null;
    }

    return this.content.assetUrl(this.context(), blink);
  });

  protected readonly intro = computed<string>(() => this.config().intro);

  /**
   * Die Aufnahme zur Ansage, wenn es eine gibt. `intro_audio_path` trägt wie
   * bei Dialogzeilen bereits den vollen Unterpfad („audio/voices/…"), deshalb
   * `assetUrl` statt `assetUrl` mit Ordner.
   */
  protected readonly introAudioUrl = computed<string | undefined>(() => {
    const audioPath = this.config().intro_audio_path;

    if (audioPath === undefined) {
      return undefined;
    }

    return this.content.assetUrl(this.context(), audioPath);
  });

  /**
   * Was unter der Bühne steht — Erfolg, Fehlwurf oder die Anleitung. Bewusst
   * hier und nicht als Verzweigungskette im Rahmen: Der Rahmen soll nur noch
   * entscheiden, ob überhaupt etwas dasteht.
   */
  protected readonly message = computed<string | null>(() => {
    if (this.celebrated()) {
      return `${this.targetName()} gefangen!`;
    }

    if (this.caught()) {
      // Die Fangsequenz läuft — jetzt gehört die Aufmerksamkeit dem Ball.
      return null;
    }

    if (this.missed()) {
      return 'Knapp daneben. Noch einmal!';
    }

    if (this.weakFlick()) {
      return 'Etwas mehr Schwung!';
    }

    return this.throwCount()===0 && !this.flying() ? (this.holding() ? 'Loslassen!' : this.inputMode.mode()==='gamepad' ? 'A · Werfen' : this.inputMode.mode()==='keyboard' ? 'Ziehen / Leertaste' : 'Zum Ring wischen') : null;
  });

  protected readonly returning = computed(() => this.throwState() === 'zurueck');
  protected readonly holding = computed<boolean>(() => this.throwState() === 'zieht');
  protected readonly flying = computed<boolean>(() => this.throwState() === 'fliegt');
  protected readonly caught = computed<boolean>(() => this.throwState() === 'gefangen');

  /** Wie bei jedem Story-Text: im Vorlesemodus spricht die Computerstimme von allein. */
  private readonly speakIntro = effect(() => {
    const text = this.intro();
    const audioUrl = this.introAudioUrl();

    untracked(() => {
      if (this.narration.mode() === 'listen') {
        this.narration.speak(text, audioUrl);
      }
    });
  });

  constructor() {
    const win=this.document.defaultView;
    const syncVisibility=()=>this.unfocused.set(this.document.hidden);
    const blur=()=>this.unfocused.set(true);
    win?.addEventListener('blur',blur);
    win?.addEventListener('focus',syncVisibility);
    this.document.addEventListener('visibilitychange',syncVisibility);
    inject(DestroyRef).onDestroy(new BoardNavigation(this.hostElement.nativeElement,true,{blocked:()=>this.suspended(),cancel:()=>{if(this.activePointerId===null)return false;this.cancelOnBlur();return true;}}).attach());
    // Pause cancels a held pointer and freezes the visible flight/capture, not
    // just its button. Rearm fallback completion timers on actual resume.
    effect(()=>{
      const stopped=this.suspended();
      untracked(()=>{
        if(stopped){
          this.cancelOnBlur();this.clearTimer(this.flightTimer);this.flightTimer=null;
          this.clearTimer(this.catchTimer);this.catchTimer=null;
        }else if(this.flying()) this.watchFlight();
        else if(this.caught()&&!this.celebrated()) this.watchCatch();
      });
    });
    const onKey=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.repeat||this.suspended()||event.ctrlKey||event.metaKey||event.altKey||
        ![' ','Enter'].includes(event.key))return;
      const active=this.document.activeElement;
      if(active!==this.document.body&&active!==this.ballElement()?.nativeElement&&active!==this.hostElement.nativeElement)return;
      // The focused ball already owns the native click. Handle only body or
      // host keyboard shortcuts; this avoids a duplicate launch on keyup.
      if(active===this.ballElement()?.nativeElement)return;
      event.preventDefault();this.throwBall();
    };
    win?.addEventListener('keydown',onKey);
    inject(DestroyRef).onDestroy(() => {
      win?.removeEventListener('blur',blur);win?.removeEventListener('focus',syncVisibility);win?.removeEventListener('keydown',onKey);
      this.document.removeEventListener('visibilitychange',syncVisibility);
      this.stopRing();
      this.clearReturnTimer();
      this.clearTimer(this.hopTimer);
      this.clearTimer(this.hopMotionTimer);
      this.clearTimer(this.introTimer);
      this.clearTimer(this.flightTimer);
      this.clearTimer(this.catchTimer);
      if (this.activePointerId !== null) this.stopTracking(this.activePointerId);
    });
  }

  /**
   * Beide Uhren starten hier und nicht im Konstruktor: `scheduleHop` liest
   * `config()`, und eine Pflicht-Eingabe ist im Konstruktor noch nicht gesetzt.
   * Der Zugriff dort warf NG0950 und ließ die Bühne komplett leer.
   */
  ngOnInit(): void {
    this.introTimer =
      this.document.defaultView?.setTimeout(() => this.introVisible.set(false), INTRO_VISIBLE_MS) ??
      null;

    this.scheduleHop();
  }

  // ── Das Ziel ─────────────────────────────────────────────────────────────

  /**
   * Das Ziel läuft nicht durch, es steht und springt: Nach ein paar Sekunden
   * wechselt es auf einen der beiden anderen Plätze (Vorbild: Let's Go). Der
   * nächste Sprung wird jedes Mal neu geplant, weil die Standzeit einen
   * Zufallsanteil trägt — ein gleichmäßiger Takt wäre nach drei Würfen
   * abgezählt.
   */
  private scheduleHop(): void {
    this.clearTimer(this.hopTimer);

    const base = DWELL_MS[this.config().speed] * (this.throwCount() >= EASY_FROM_THROW ? 2 : 1);
    const dwell = base * (1 + (Math.random() * 2 - 1) * DWELL_JITTER_SHARE);

    this.hopTimer =
      this.document.defaultView?.setTimeout(() => {
        this.hopTimer = null;
        this.hop();
      }, dwell) ?? null;
  }

  private hop(): void {
    // Solange ein Ball unterwegs ist, bleibt das Ziel stehen — sonst springt es
    // unter dem fliegenden Ball weg und ein sauberer Wurf sähe aus wie Pech.
    if (this.throwState() === 'gefangen') {
      return;
    }

    if (this.suspended() || this.throwState() === 'fliegt' || this.throwState() === 'zieht') {
      this.scheduleHop();

      return;
    }

    const others = TARGET_SLOTS.filter((slot: TargetSlot) => slot !== this.targetSlot());

    this.targetSlot.set(others[Math.floor(Math.random() * others.length)]);
    this.hopping.set(true);
    this.clearTimer(this.hopMotionTimer);
    this.hopMotionTimer = this.document.defaultView?.setTimeout(() => {
      this.hopping.set(false);
      this.hopMotionTimer = null;
    }, 420) ?? null;
    this.scheduleHop();
  }

  // ── Der Wischer ──────────────────────────────────────────────────────────

  /** Ein Finger (oder die Maus) nimmt den Ball auf. */
  protected onBallPointerDown(event: PointerEvent): void {
    const ballElement = this.ballElement()?.nativeElement;

    if (this.throwState() !== 'bereit' || this.suspended() || ballElement === undefined || event.button!==0 || !event.isPrimary || this.activePointerId!==null) {
      return;
    }

    this.introVisible.set(false);
    // Sonst zieht der Browser stattdessen die Seite oder das Ballbild.
    event.preventDefault();
    try { ballElement.setPointerCapture(event.pointerId); } catch { /* Window listener is the fallback. */ }

    this.activePointerId = event.pointerId;
    this.isTouchThrow = event.pointerType==='touch' || event.pointerType==='pen';
    const stage = this.stageElement()?.nativeElement.getBoundingClientRect();
    const ball = ballElement.getBoundingClientRect();
    this.aimOrigin = { x: centerX(ball) - (stage?.left ?? 0), y: centerY(ball) - (stage?.top ?? 0) };
    this.clearPreview();
    this.pointerStart = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    this.dragOffset = { x: 0, y: 0 };
    this.flickSamples = [this.pointerStart];
    this.missed.set(false);
    this.weakFlick.set(false);
    this.applyDragOffset();
    this.throwState.set('zieht');
    this.startRing();

    // Das Mitziehen schreibt nur Custom Properties — dafür muss Angular nicht
    // bei jedem Zwischenschritt neu zeichnen.
    this.zone.runOutsideAngular(() => {
      const win=this.document.defaultView;
      win?.addEventListener('pointerdown',this.cancelOtherPointer,true);
      win?.addEventListener('pointermove', this.handlePointerMove);
      win?.addEventListener('pointerup', this.handlePointerUp);
      win?.addEventListener('pointercancel', this.handlePointerCancel);
      win?.addEventListener('blur', this.cancelOnBlur);
      win?.addEventListener('resize', this.cancelOnBlur);
      this.document.addEventListener('visibilitychange',this.cancelOnHide);
      ballElement.addEventListener('lostpointercapture', this.handlePointerCancel);
    });
  }

  private readonly cancelOtherPointer=(event:PointerEvent):void=>{if(this.activePointerId!==null&&event.pointerId!==this.activePointerId&&event.pointerType!=='mouse')this.cancelOnBlur();};

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) {
      return;
    }

    if(event.pointerType!=='mouse'&&event.cancelable)event.preventDefault();
    this.dragOffset = {
      x: event.clientX - this.pointerStart.x,
      y: event.clientY - this.pointerStart.y,
    };
    this.applyDragOffset();
    for(const sample of event.getCoalescedEvents?.() ?? []) this.rememberSample(sample);
    this.rememberSample(event);
    this.drawPreview();
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) {
      return;
    }

    this.dragOffset = { x: event.clientX - this.pointerStart.x, y: event.clientY - this.pointerStart.y };
    this.applyDragOffset();
    this.rememberSample(event);
    this.stopTracking(event.pointerId);
    this.zone.run(() => this.release());
  };

  private readonly handlePointerCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;
    this.stopTracking(event.pointerId);
    this.zone.run(() => this.returnBall());
  };

  private readonly cancelOnBlur = ():void => {
    if(this.activePointerId===null) return;
    this.stopTracking(this.activePointerId);
    this.zone.run(()=>this.returnBall());
  };

  private readonly cancelOnHide=():void=>{if(this.document.hidden)this.cancelOnBlur();};

  /** Der Finger ist weg — jetzt entscheidet der Schwung, ob und wohin es geht. */
  private release(): void {
    if(this.suspended()){this.returnBall();return;}
    const flick = this.readFlick();

    if (flick === null) {
      this.weakFlick.set(true);
      this.returnBall();

      return;
    }

    this.launch(flick);
  }

  /**
   * Richtung und Weite aus den letzten Messpunkten. `null` heißt: das war ein
   * Antippen oder ein Schubsen, kein Wurf.
   */
  private readFlick(): Flick | null {
    const stageHeight=this.stageElement()?.nativeElement.getBoundingClientRect().height ?? 0;
    return estimateFlick(this.flickSamples,this.dragOffset,stageHeight,this.isTouchThrow);
  }

  private rememberSample(event: PointerEvent): void {
    const last=this.flickSamples.at(-1);
    if(last && (event.timeStamp<last.time || (event.timeStamp===last.time && event.clientX===last.x && event.clientY===last.y))) return;
    this.flickSamples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });

    // Mehr als eine Handvoll Punkte braucht niemand — das Fenster ist kurz.
    if (this.flickSamples.length > 24) {
      this.flickSamples.shift();
    }
  }

  private stopTracking(pointerId: number): void {
    const ballElement = this.ballElement()?.nativeElement;

    const win=this.document.defaultView;
    win?.removeEventListener('pointerdown',this.cancelOtherPointer,true);
    win?.removeEventListener('pointermove', this.handlePointerMove);
    win?.removeEventListener('pointerup', this.handlePointerUp);
    win?.removeEventListener('pointercancel', this.handlePointerCancel);
    win?.removeEventListener('blur', this.cancelOnBlur);
    win?.removeEventListener('resize', this.cancelOnBlur);
    this.document.removeEventListener('visibilitychange',this.cancelOnHide);
    ballElement?.removeEventListener('lostpointercapture', this.handlePointerCancel);
    this.clearPreview();
    this.stopRing();
    this.activePointerId = null;

    if (ballElement?.hasPointerCapture(pointerId) === true) {
      try { ballElement.releasePointerCapture(pointerId); } catch { /* already released */ }
    }

  }

  // ── Der Wurf ─────────────────────────────────────────────────────────────

  /**
   * Der Weg über die Tastatur und über den beschrifteten Knopf: geworfen wird
   * mit Zielhilfe genau dorthin, wo das Ziel gerade steht. Ohne Zielhilfe wäre
   * das Spiel per Tastatur nicht spielbar.
   */
  protected throwBall(): void {
    if (this.throwState() !== 'bereit' || this.suspended()) {
      return;
    }

    this.introVisible.set(false);
    this.setRing(.72);
    this.dragOffset = { x: 0, y: 0 };
    this.applyDragOffset();
    this.missed.set(false);
    this.weakFlick.set(false);

    const aimed = this.aimAtTarget();

    if (aimed === null) {
      return;
    }

    this.launch(aimed);
  }

  /** Ball weg, Vorzeichen gesetzt, Uhr läuft. */
  private launch(flick: Flick): void {
    this.throwCount.update((count: number) => count + 1);

    // Ab dem sicheren Wurf zählt nicht mehr, wohin gewischt wurde: der Ball
    // fliegt sichtbar zum Ziel, sonst sähe der geschenkte Fang aus wie ein Fehler.
    const guaranteed = this.throwCount() >= GUARANTEED_FROM_THROW;

    const flight = guaranteed ? (this.aimAtTarget() ?? flick) : flick;
    this.applyFlightPath(flight);
    this.quality.set(null);
    this.flightDuration=flight.durationMs;
    this.throwState.set('fliegt');

    if (this.reducedMotion()) {
      // Ohne Flugbahn gibt es kein `animationend`, das die Landung meldet.
      this.land();
    } else {
      this.watchFlight();
    }
  }

  private watchFlight():void{
    this.clearTimer(this.flightTimer);
    this.flightTimer=this.document.defaultView?.setTimeout(()=>{
      if(this.flying()&&!this.suspended())this.land();
    },this.flightDuration+300)??null;
  }
  private watchCatch():void{
    this.clearTimer(this.catchTimer);
    this.catchTimer=this.document.defaultView?.setTimeout(()=>{
      if(this.caught()&&!this.suspended())this.celebrated.set(true);
    },3500)??null;
  }

  /** Die Flugbahn ist durch — hier fällt die Trefferentscheidung. */
  protected onFlightEnd(event: AnimationEvent): void {
    if (event.target !== event.currentTarget || this.suspended() || this.throwState() !== 'fliegt') {
      return;
    }

    this.land();
  }

  /** Die Fangsequenz ist durch — jetzt erst steht der Name da. */
  protected onCatchEnd(event: AnimationEvent): void {
    if (event.target !== event.currentTarget || this.suspended() || !this.caught() || !event.animationName.includes('eqPokeballCatch')) {
      return;
    }

    this.clearTimer(this.catchTimer);
    this.catchTimer=null;
    this.celebrated.set(true);
  }

  protected markBlinkFailed(): void {
    this.blinkFailed.set(true);
  }

  protected finish(): void {
    this.narration.stop();
    this.finishStep({ kind: 'story' });
  }

  /**
   * Treffer oder nicht. Gemessen werden **beide** Kästen im selben Augenblick —
   * damit können Anzeige und Logik nicht auseinandergehen, auch wenn der
   * Zeitgeber auf einem ausgelasteten Gerät spät dran ist.
   */
  private land(): void {
    this.clearTimer(this.flightTimer);
    this.flightTimer = null;
    const hit = this.hitQuality();
    if (hit !== null) {
      this.quality.set(hit);
      this.narration.stop();
      this.sound.play('collect');
      pulseHaptic(hit === 'Volltreffer' ? 45 : 22,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
      this.throwState.set('gefangen');
      this.watchCatch();

      return;
    }

    this.missed.set(true);
    this.sound.play('land');
    this.returnBall();
  }

  private hitQuality(): 'Volltreffer' | 'Treffer' | 'Gefangen' | null {
    if (this.reducedMotion() || this.throwCount() >= GUARANTEED_FROM_THROW) {
      return 'Gefangen';
    }

    const targetElement = this.targetElement()?.nativeElement;
    const ballElement = this.ballElement()?.nativeElement;

    if (targetElement === undefined || ballElement === undefined) {
      return null;
    }

    const targetBox = targetElement.getBoundingClientRect();
    const ballBox = ballElement.getBoundingClientRect();
    const share =
      this.throwCount() >= EASY_FROM_THROW ? HIT_TOLERANCE_SHARE * 2 : HIT_TOLERANCE_SHARE;

    const dx=centerX(targetBox)-centerX(ballBox), dy=centerY(targetBox)-centerY(ballBox);
    const outer=landingQuality(dx,dy,targetBox.width*share,targetBox.height*share);
    if (!outer) return null;
    const precise=landingQuality(dx,dy,targetBox.width*share*this.ringScale,targetBox.height*share*this.ringScale);
    return precise && this.ringScale<=.60 ? 'Volltreffer' : 'Treffer';
  }

  /** Kurzer Rückweg an den Startplatz, danach ist der Ball wieder greifbar. */
  private returnBall(): void {
    const ball = this.ballElement()?.nativeElement;
    const stage = this.stageElement()?.nativeElement;
    if (ball && stage) {
      const current = ball.getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      // Der Ball steht im Grid zentriert und in dessen unterster Zeile.
      const offsetX = centerX(current) - centerX(bounds);
      const offsetY = centerY(current) - (bounds.bottom - ball.offsetHeight / 2);
      this.hostElement.nativeElement.style.setProperty('--pokemon-return-x', `${offsetX}px`);
      this.hostElement.nativeElement.style.setProperty('--pokemon-return-y', `${offsetY}px`);
    }
    this.dragOffset = { x: 0, y: 0 };
    this.applyDragOffset();
    this.setRing(1);
    this.throwState.set('zurueck');
    this.clearReturnTimer();

    this.returnTimer =
      this.document.defaultView?.setTimeout(() => {
        this.returnTimer = null;
        this.throwState.set('bereit');
      }, RETURN_MS) ?? null;
  }

  private clearReturnTimer(): void {
    this.clearTimer(this.returnTimer);
    this.returnTimer = null;
  }

  private clearTimer(timer: number | null): void {
    if (timer !== null) {
      this.document.defaultView?.clearTimeout(timer);
    }
  }

  // ── Geometrie ────────────────────────────────────────────────────────────

  /** Der Wurf, der garantiert dort landet, wo das Ziel **jetzt** steht. */
  private aimAtTarget(): Flick | null {
    const targetElement = this.targetElement()?.nativeElement;
    const ballElement = this.ballElement()?.nativeElement;

    if (targetElement === undefined || ballElement === undefined) {
      return null;
    }

    const targetBox = targetElement.getBoundingClientRect();
    const ballBox = ballElement.getBoundingClientRect();
    // Der Sprung kann beim assisted Wurf bereits in Bewegung sein. Das Ziel
    // landet spätestens nach dem Übergang am Slot; nicht auf den Zwischenstand zielen.
    const lane = targetElement.parentElement?.getBoundingClientRect();
    const slot = this.targetSlot();
    const targetX = lane === undefined ? centerX(targetBox) : slot === 'links'
      ? lane.left + targetBox.width/2 : slot === 'rechts' ? lane.right-targetBox.width/2 : centerX(lane);
    const x = targetX - centerX(ballBox) + this.dragOffset.x;
    const y = centerY(targetBox) - centerY(ballBox) + this.dragOffset.y;
    const distance = Math.hypot(x - this.dragOffset.x, y - this.dragOffset.y);

    return {
      x,
      y,
      distance,
      durationMs: clamp((distance / FLIGHT_PIXELS_PER_SECOND) * 1000, 450, MAX_FLIGHT_MS),
    };
  }

  private startRing(): void {
    this.stopRing();
    const win=this.document.defaultView;
    this.ringStarted=performance.now();
    this.setRing(this.reducedMotion() ? .65 : 1);
    if (!win || this.reducedMotion()) return;
    this.zone.runOutsideAngular(()=>{
      const draw=(now:number):void=>{
        if(this.activePointerId===null)return;
        this.setRing(catchRingScale(now-this.ringStarted,this.config().speed));
        this.ringFrame=win.requestAnimationFrame(draw);
      };
      this.ringFrame=win.requestAnimationFrame(draw);
    });
  }

  private setRing(scale:number):void {
    this.ringScale=scale;
    const style=this.hostElement.nativeElement.style;
    style.setProperty('--catch-ring',String(scale));
    style.setProperty('--catch-ring-color',scale<=.60?'#77f5a1':'#ffd36a');
  }

  private stopRing():void {
    if(this.ringFrame!==null)this.document.defaultView?.cancelAnimationFrame(this.ringFrame);
    this.ringFrame=null;
  }

  private applyDragOffset(): void {
    const style = this.hostElement.nativeElement.style;

    style.setProperty('--pokemon-catch-drag-x', `${this.dragOffset.x}px`);
    style.setProperty('--pokemon-catch-drag-y', `${this.dragOffset.y}px`);
  }

  private clearPreview(): void {
    this.aimOverlay()?.nativeElement.setAttribute('opacity', '0');
  }

  private drawPreview(): void {
    const flick = this.readFlick();
    const path = this.aimTrail()?.nativeElement;
    const end = this.aimPoint()?.nativeElement;
    if (!flick || !path || !end || this.reducedMotion()) { this.clearPreview(); return; }
    const startX = this.aimOrigin.x + this.dragOffset.x, startY = this.aimOrigin.y + this.dragOffset.y;
    const endX = this.aimOrigin.x + flick.x, endY = this.aimOrigin.y + flick.y;
    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2 - flick.distance * ARC_SHARE;
    path.setAttribute('d', `M${startX} ${startY} Q${midX} ${2*midY-(startY+endY)/2} ${endX} ${endY}`);
    end.setAttribute('cx', String(endX)); end.setAttribute('cy', String(endY));
    this.aimOverlay()?.nativeElement.setAttribute('opacity', '1');
  }

  /** Ziel, Bogenhöhe und Flugzeit als Custom Properties für die Bildfolge. */
  private applyFlightPath(flick: Flick): void {
    const style = this.hostElement.nativeElement.style;

    style.setProperty('--pokemon-catch-throw-x', `${flick.x}px`);
    style.setProperty('--pokemon-catch-throw-y', `${flick.y}px`);
    style.setProperty('--pokemon-catch-arc', `${flick.distance * ARC_SHARE}px`);
    style.setProperty('--pokemon-catch-flight', `${Math.round(flick.durationMs)}ms`);
  }
}

function centerX(box: DOMRect): number {
  return box.left + box.width / 2;
}

function centerY(box: DOMRect): number {
  return box.top + box.height / 2;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
