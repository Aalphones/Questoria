import {actionAmbience} from '../action-ambience';
import {PhysicsAudio} from '../../../services/physics/physics-audio';
import type {ControlArtKey} from '../../../services/control-art';
import { InputModeService } from '../../../services/input-mode.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  PlatformerConfig,
  PlatformerGate,
  PlatformerLine,
  SoundEvent,
} from '../../../models/content.types';
import type { PlatformerSpell } from '../../../models/gesture.types';
import { EventContext, EventOutcome } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { helpText } from '../../../services/perks.rules';
import { Icon } from '../../../ui/icon/icon';
import { QuestionStrip } from '../../../ui/question-strip/question-strip';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { StockBar, StockItem } from '../../../ui/stock-bar/stock-bar';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { GestureTrace } from '../gesture/gesture-trace';
import { questionAudioUrlOf } from '../question-audio';
import { describeAnswers } from './answer-places';
import { readClimbColors } from './climb-colors';
import { ClimbLook, ClimbSegment, climbLook, firstImageUrls } from './climb-look';
import {
  ClimbFinds,
  ClimbSave,
  NEW_CLIMB,
  collected,
  hasAllThreads,
  heldFinds,
  newFinds,
} from './climb-progress';
import { Gate } from './gates';
import { AssistedRun, CLASSIC_RUN } from './controls';
import { Box, Level } from './level';
import { GateAnswer, PlatformerGame } from './platformer-game';
import { readLevel } from './platformer.types';
import { Skills, skillsFrom } from './skills';

const OPEN_NOTICE = 'Genau! Das Tor ist offen.';
/** So lange bleibt die Frage nach der richtigen Antwort noch stehen. */
const OPEN_NOTICE_MS = 2500;
/** Lesezeit einer Zeile: je Wort, dazu etwas zum Hinschauen, aber nie kürzer als das Minimum. */
const LINE_MS_PER_WORD = 450;
const LINE_MS_EXTRA = 2000;
const LINE_MS_MINIMUM = 4000;
/** So lange steht zu Beginn aufgeklappt, welche Gebäude helfen. */
const PRAISE_MS = 2600;

/**
 * Eventtyp `platformer`: ein Kletterlevel mit null bis fünf Fragentoren. Zeichnen und Rechnen
 * liegen in `PlatformerGame`, hier stehen Vorrat, Frage, Sprechblase, Tasten und das Ergebnis.
 */
@Component({
  selector: 'qst-platformer',
  imports:[Icon,QuestionStrip,ReadAloudButton,StockBar,GestureTrace,SolvedTransition],
  templateUrl: './platformer.html',
  styleUrl: './platformer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'episode-stage-fill',
    role: 'group',
    '[attr.aria-label]': 'keyHelp()',
    tabindex: '-1',
    '[class.platformer--touch]': 'showButtonPads()',
    '[class.platformer--finger]': 'fingerMode()',
  },
})
export class Platformer {
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly physicsAudio=new PhysicsAudio();
  private readonly narration = inject(NarrationService);
  private readonly pause = inject(StagePause);
  private readonly run = inject(EpisodeRun);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<PlatformerConfig>();
  readonly context = input.required<EventContext>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stockElement = viewChild.required('stockBar', { read: ElementRef<HTMLElement> });
  private readonly top = viewChild.required<ElementRef<HTMLElement>>('top');
  private readonly runPad = viewChild.required<ElementRef<HTMLElement>>('runPad');
  private readonly jumpPad = viewChild.required<ElementRef<HTMLElement>>('jumpPad');
  private readonly contextPad = viewChild<ElementRef<HTMLElement>>('contextPad');

  private readonly level = computed<Level>(() =>
    readLevel(this.config().level, this.config().gates),
  );
  private readonly climb = signal<ClimbSave>(NEW_CLIMB);
  /** Was die Figur gerade hält. Gesichert wird erst am Haltepunkt. */
  private readonly held = linkedSignal<ClimbSave>(() => this.climb());
  private readonly finds = computed<ClimbFinds>(() => newFinds(this.held()));
  private readonly gate = signal<Gate | null>(null);
  /** Das eben geöffnete Tor, solange seine Frage noch steht. */
  private readonly openedGate = signal<Gate | null>(null);
  private readonly isMissed = signal(false);
  private readonly spokenLine = signal<PlatformerLine | null>(null);
  /** Die Lesezeit der Zeile ist um. Eine längere Aufnahme darf trotzdem ausreden. */
  private readonly isLineRead = signal(false);
  private readonly look = computed<ClimbLook>(() =>
    climbLook(this.config().look, (assetId: string) =>
      this.content.assetUrl(this.context(), assetId),
    ),
  );
  /** `null`, bis die ersten Bilder da sind. */
  private readonly game = signal<PlatformerGame | null>(null);
  protected readonly loadError = signal(false);
  private readonly castSpells = signal<readonly string[]>([]);
  private readonly column = signal(-1);
  protected readonly activeSpell = signal<PlatformerSpell | null>(null);
  protected readonly availableSpells = computed(() => (this.config().spells ?? []).filter(spell =>
    this.game() !== null && this.column() >= 0 && Math.abs(spell.at - this.column()) <= 3 &&
    !this.castSpells().includes(spell.id),
  ));
  private openedTimer: ReturnType<typeof setTimeout> | undefined;
  private lineTimer: ReturnType<typeof setTimeout> | undefined;
  private praiseTimer: ReturnType<typeof setTimeout> | undefined;

  /** Welche Gebäude helfen. Bleibt als zugeklappter Hinweis erreichbar. */
  protected readonly help = signal<string | null>(null);
  protected readonly praised = signal<string | null>(null);

  /** Schirm und Laterne, wie sie im Atelier geflickt wurden. */
  protected readonly skills = computed<Skills>(() => skillsFrom(this.context().powers));
  protected readonly keyHelp = computed<string>(() => {
    const help = this.fingerMode()?'Figur mit dem Finger führen, hochwischen springt. Loslassen hält an.':this.assistedRun().enabled
      ? 'Auto-Lauf. Tippen oder hochwischen springt. Pfeiltasten wählen Richtung, Pfeil abwärts hält an. Leertaste springt.'
      : 'Mit dem Daumen-Stick oder den Pfeiltasten laufen. Großer Knopf oder Leertaste springt.';

    return this.skills().hasUmbrella ? `${help} In der Luft gehalten gleitest du.` : help;
  });

  protected readonly inputMode = inject(InputModeService);
  protected readonly hasPads = computed(() => this.inputMode.showTouchControls());
  protected readonly assistedRun = signal<AssistedRun>(CLASSIC_RUN);
  protected readonly fingerMode = signal(false);
  protected readonly showButtonPads = computed(() => this.hasPads() && (!this.fingerMode()||this.inputMode.touchOverride()));
  protected readonly optionsOpen=signal(false);
  private explicitlyChosenMode=false;
  private appliedTouchOverride: boolean | undefined;
  private readonly defaultFinger = effect(() => {
    const game = this.game(), device = this.inputMode.device(), override = this.inputMode.touchOverride();
    if (!game || this.explicitlyChosenMode) return;
    untracked(() => {
      const finger = device === 'mouse' && !override;
      const explicitOverride = this.appliedTouchOverride !== undefined && this.appliedTouchOverride !== override;
      this.appliedTouchOverride = override;
      this.fingerMode.set(finger);
      // Device detection is triggered by the input itself; only explicit mode
      // changes should clear actions that are already physically held.
      game.setFingerMode(finger, explicitOverride);
    });
  });
  protected readonly assistAvailable = computed(() => this.game() !== null);
  /** Ohne Bilder geht es sofort los, dann blitzte der Hinweis nur auf. */
  protected readonly isLoading = computed<boolean>(
    () => this.game() === null && (this.config().physics_profile!==undefined || firstImageUrls(this.look()).length > 0 || this.loadError()),
  );

  protected readonly line = computed<PlatformerLine | null>(() => {
    const line = this.spokenLine();
    const isHeard = line !== null && this.narration.spokenLine()?.text === line.text;

    return this.isLineRead() && !isHeard ? null : line;
  });
  protected readonly lineAudioUrl = computed<string | undefined>(() =>
    this.audioUrlOf(this.line()),
  );

  protected readonly questionIndex = computed(() => (this.gate() ?? this.openedGate())?.index ?? 0);
  protected readonly missedGate = computed(() => (this.climb().gateMistakes?.[this.questionIndex()] ?? 0) > 0);
  protected readonly question = computed<PlatformerGate | null>(() => {
    const gate = this.gate() ?? this.openedGate();

    return gate === null ? null : (this.config().gates?.[gate.index] ?? null);
  });
  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.question()?.question_audio_path),
  );
  protected readonly notice = computed<string | null>(() => {
    if (this.gate() === null) {
      return OPEN_NOTICE;
    }

    return this.isMissed() ? MISS_NOTICE : null;
  });
  /**
   * Frage und Antworten oder die Zeile des Begleiters für Vorleseprogramme. Das Ergebnis meldet
   * die Fragezeile selbst.
   */
  protected readonly announcement = computed<string>(() => {
    const gate = this.gate();
    const line = this.line();

    if (gate === null) {
      return line === null ? '' : `${line.speaker_name}: ${line.text}`;
    }

    const { question = '' } = this.config().gates?.[gate.index] ?? {};

    return `${question} ${describeAnswers(gate.blocks, this.labels()[gate.index] ?? [])}`;
  });

  /** Was dieses Level hergibt und die Welt als Rohstoff führt, von Anfang an sichtbar. */
  protected readonly stock = computed<readonly StockItem[]>(() => {
    const level = this.level();
    const { thread, button, treasure } = this.config().loot ?? {};
    const finds = this.finds();
    const hasThreads =
      level.threads.length > 0 || level.boxes.some((box: Box) => box.content === 'threads');
    const amounts = new Map<string, number>();
    const add = (resource: string | undefined, isInLevel: boolean, amount: number): void => {
      if (resource !== undefined && isInLevel) {
        amounts.set(resource, (amounts.get(resource) ?? 0) + amount);
      }
    };

    add(thread, hasThreads, finds.thread);
    add(button, level.buttons.length > 0, finds.button);
    add(treasure, level.treasures.length > 0, finds.treasure);

    return [...amounts].map(([id, amount]: [string, number]) => this.stockItem(id, amount));
  });

  private readonly labels = computed<readonly (readonly string[])[]>(() =>
    (this.config().gates ?? []).map((gate: PlatformerGate) =>
      gate.answers.map((answer: { readonly label: string }) => answer.label),
    ),
  );

  protected readonly finishRequested=signal(false);
  private readonly followPause = effect(() => {
    const game = this.game();
    const isPaused = this.pause.isOpen() || this.activeSpell() !== null || this.optionsOpen();

    untracked(() => {
      if (isPaused) {
        game?.pause();
        this.narration.setPaused('platformer',true);
        clearTimeout(this.lineTimer);
      } else {
        this.narration.setPaused('platformer',false);
        game?.play();
        this.startReadingTime();
        // Sonst stünde der Fokus auf dem Pausenknopf, und die Leertaste öffnete sie wieder.
        this.host.nativeElement.focus({ preventScroll: true });
      }
    });
  });

  constructor() {
    actionAmbience(()=>{const id=this.config().ambience_asset_id;return id?this.content.assetUrl(this.context(),id):null;},
      ()=>!!this.game()&&!this.pause.isOpen()&&!this.optionsOpen()&&this.activeSpell()===null&&!this.finishRequested());
    this.run.trackInteraction({ climb: this.climb, magic: this.castSpells });
    effect(() => this.run.heldButtons.set(this.held().buttons));
    this.pause.ways.set([
      { label:'Anleitung anhören',icon:'sound',run:()=>{const line=this.spokenLine();if(line)this.narration.speak(line.text,this.audioUrlOf(line));} },
      { label: 'Hilf mir rüber', icon: 'jump', run: () => this.game()?.help() },
      {
        label: 'Zum letzten Haltepunkt',
        icon: 'back',
        run: () => this.game()?.returnToCheckpoint(),
      },
    ]);
    afterNextRender(() => void this.start());
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.openedTimer);
      clearTimeout(this.lineTimer);
      clearTimeout(this.praiseTimer);
      this.narration.stop();this.narration.setPaused('platformer',false);
      this.pause.ways.set([]);
    });
  }

  protected beginMagic(spell: PlatformerSpell): void {
    if (!this.availableSpells().includes(spell)) return;
    this.game()?.pause();
    this.activeSpell.set(spell);
  }

  protected castMagic(): void {
    const spell = this.activeSpell();
    if (spell === null || this.castSpells().includes(spell.id)) return;
    this.game()?.castMagic(spell.effect);
    this.castSpells.update(ids => [...ids, spell.id]);
    this.sound.play(spell.sound ?? 'gate_right');
    this.activeSpell.set(null);
  }

  protected readonly contextActive=signal(false);
  private readonly failedControlArt=signal<ReadonlySet<string>>(new Set());
  protected controlArtFailed(url:string):void{this.failedControlArt.update(old=>new Set([...old,url]));}
  protected hasContextTool(): boolean {
    const profile = this.config().physics_profile;
    return profile !== undefined && profile.version === 2 &&
      (profile.movement.tool !== 'none'||profile.movement.actions.includes('grip'));
  }

  protected contextLabel():string {
    const profile=this.config().physics_profile;
    if(profile?.version!==2)return 'Interagieren';
    return profile.movement.tool==='rope'?'Seil':profile.movement.tool==='staff'?'Stab':profile.movement.actions.includes('grip')?'Greifen':'Schieben';
  }
  protected controlArt(key:ControlArtKey):string|null{const id=this.config().control_art?.[key];const url=id?this.content.assetUrl(this.context(),id):null;return url&&!this.failedControlArt().has(url)?url:null;}
  protected controlBackground(key:ControlArtKey):string|null{const src=this.controlArt(key);return src?`url("${src}")`:null;}
  protected optionsChanged(open:boolean):void{this.optionsOpen.set(open);if(!open)this.returnFocus();}

  protected toggleAssistMode(): void {
    if (this.pause.isOpen() || this.activeSpell() !== null) return;
    const game=this.game();
    if (!game) return;
    this.explicitlyChosenMode=true;
    if (this.assistedRun().enabled) {
      game.setAssistedMode(false);
      this.fingerMode.set(false);
    } else if (this.fingerMode()) {
      game.setFingerMode(false);
      this.fingerMode.set(false);
      game.setAssistedMode(true);
    } else {
      game.setFingerMode(true);
      this.fingerMode.set(true);
    }
    this.returnFocus();
  }

  protected reverseAssist(): void {
    if (this.pause.isOpen() || this.activeSpell() !== null) return;
    this.game()?.reverseAssistedRun();
    this.returnFocus();
  }

  protected toggleAssistMovement(): void {
    if (this.pause.isOpen() || this.activeSpell() !== null) return;
    this.game()?.toggleAssistedRun();
    this.returnFocus();
  }

  /** Nach dem Tippen auf den Hinweis soll die Leertaste wieder springen. */
  protected returnFocus(): void {
    this.host.nativeElement.focus({ preventScroll: true });
  }

  /** Die Kamera hält die Figur unterhalb von Frage und Meldungen. */
  private followMessages(game: PlatformerGame): void {
    const top = this.top().nativeElement;
    const observer = new ResizeObserver((): void => {
      // Only a gate or actual message covers the level, never the corner stock chip.
      const bounds = this.host.nativeElement.getBoundingClientRect();
      const banners = [...top.querySelectorAll<HTMLElement>('.platformer__question, .platformer__bubble, .platformer__note')];
      game.coverTop(Math.max(0, ...banners.map(banner => banner.getBoundingClientRect().bottom - bounds.top)));
    });

    observer.observe(top);
    this.destroyRef.onDestroy((): void => observer.disconnect());
  }

  protected resetPhysicsCheckpoint():void {
    const {platformerPhysics: discarded,...old}=this.climb();
    if(discarded===undefined)return;
    this.climb.set({...old,checkpoint:null});
    void this.start();
  }

  protected hasPhysicsCheckpoint():boolean{return this.config().physics_profile!==undefined&&this.climb()['platformerPhysics']!==undefined;}

  protected async start(): Promise<void> {
    this.loadError.set(false);
    const game = this.createGame();

    this.destroyRef.onDestroy(() => game.destroy());
    try { await game.prepare(); } catch(error) {
      game.destroy();
      console.warn('Platformer setup failed',error);
      this.loadError.set(true);
      return;
    }
    if(this.destroyRef.destroyed)return;
    for (const spell of this.config().spells ?? []) {
      if (this.castSpells().includes(spell.id)) game.castMagic(spell.effect, false);
    }
    if(this.config().physics_profile)this.pause.ways.update(ways=>ways.map(way=>way.label==='Hilf mir rüber'?{...way,label:'Hinweis ansehen'}:way));
    this.game.set(game);
    this.followMessages(game);
    this.announceHelp();
  }

  /** Nennt zu Beginn die Gebäude, die in diesem Level wirklich etwas ändern. */
  private announceHelp(): void {
    const { world_id, release_id, perks } = this.context();
    const rules = this.content.rulesFor(world_id, release_id);
    const text = rules
      ? helpText(rules, perks, {
          hasPowers: this.level().boxes.some((box: Box) => box.content !== 'threads'),
          hasColor: this.look().segments.length > 0,
        })
      : null;

    if (text !== null) {
      this.help.set(text);
    }
  }

  private createGame(): PlatformerGame {
    const canvas = this.canvas().nativeElement;
    const context = canvas.getContext('2d');

    if (context === null) {
      throw new Error('Der Browser gibt keine 2D-Zeichenfläche her.');
    }

    this.physicsAudio.prepare((this.config().physics_profile?.contact_sounds??[]).flatMap(a=>[a.impact_sound_asset_id,a.slide_sound_asset_id,a.joint_sound_asset_id]).filter((id):id is string=>!!id).map(id=>this.content.assetUrl(this.context(),id)));
    return new PlatformerGame(
      {
        canvas,
        context,
        stock: this.stockElement().nativeElement,
        controls: { run: this.runPad().nativeElement, jump: this.jumpPad().nativeElement, ...(this.contextPad() ? { context: this.contextPad()?.nativeElement } : {}), stage:canvas },
      },
      {
        level: this.level(),
        labels: this.labels(),
        colors: readClimbColors(this.host.nativeElement),
        look: this.look(),
        lines: this.config().lines ?? [],
        save: this.climb(),
        foundBefore: this.run.foundBefore(),
        skills: this.skills(),
        perks: this.context().perks,
        physics: this.config().physics_profile,
        requireArtwork:this.config().presentation_profile==='multiplane_v1',
        controlArtUrls:Object.values(this.config().control_art??{}).map(id=>this.content.assetUrl(this.context(),id)),
        assetUrl: id=>this.content.assetUrl(this.context(),id),
      },
      {
        findsChanged: (current: ClimbSave) => this.held.set(current),
        gateChanged: (gate: Gate | null) => this.enterGate(gate),
        answered: (answer: GateAnswer) => this.showAnswer(answer),
        lineReached: (line: PlatformerLine) => this.say(line),
        segmentsFinished: (segments: readonly ClimbSegment[]) => this.praise(segments),
        progressMade: (save: ClimbSave) => this.climb.set(save),
        finished: () => this.finish(),
        pauseRequested: () => this.pause.isOpen.set(true),
        sounded: (event: SoundEvent) => this.sound.play(event),
        physicalSound:cues=>this.physicsAudio.play(cues,cue=>{
          const material=this.config().physics_profile?.contact_sounds?.find(a=>a.material===cue.material);
          const id=cue.kind==='slide'||cue.kind==='roll'?material?.slide_sound_asset_id:cue.kind==='joint'?material?.joint_sound_asset_id:material?.impact_sound_asset_id;
          return id?this.content.assetUrl(this.context(),id):undefined;
        }),
        stopPhysicalSound:()=>this.physicsAudio.stop(),
        touchDetected: () => undefined,
        keyboardDetected: () => undefined,
        gamepad: () => this.inputMode.gamepad(),
        gamepadActive: () => this.inputMode.mode() === 'gamepad',
        positionChanged: (column: number) => this.column.set(column),
        contextChanged:available=>this.contextActive.set(available),
        physicsReset:()=>{
          clearTimeout(this.praiseTimer);
          this.praised.set('Die Spielobjekte stehen wieder am Start.');
          this.praiseTimer=setTimeout(()=>this.praised.set(null),PRAISE_MS);
        },
        assistChanged: (state: AssistedRun) => this.assistedRun.set(state),
      },
    );
  }

  private enterGate(gate: Gate | null): void {
    this.gate.set(gate);
    this.isMissed.set(false);

    if (gate === null) {
      // Nach der richtigen Antwort läuft die Aufnahme aus, die Frage steht ja noch da.
      if (this.openedGate() === null) {
        this.narration.stop();
      }

      return;
    }

    this.clearOpened();
    this.spokenLine.set(null);
    this.narration.stop();

    const question = this.question();

    if (question !== null && this.narration.mode() === 'listen') {
      this.narration.speak(question.question, this.questionAudioUrl());
    }
  }

  private showAnswer({ gate, isCorrect }: GateAnswer): void {
    this.isMissed.set(!isCorrect);

    if (isCorrect) {
      this.openedGate.set(gate);
      this.openedTimer = setTimeout(() => this.openedGate.set(null), OPEN_NOTICE_MS);
    }
  }

  private clearOpened(): void {
    clearTimeout(this.openedTimer);
    this.openedGate.set(null);
  }

  private say(line: PlatformerLine): void {
    // Frage und Sprechblase stritten sich sonst um denselben Platz.
    this.clearOpened();
    this.isLineRead.set(false);
    this.spokenLine.set(line);
    this.startReadingTime();

    if (this.narration.mode() === 'listen') {
      this.narration.speak(line.text, this.audioUrlOf(line));
    } else {
      this.narration.stop();
    }
  }

  /** Beginnt nach jeder Pause neu, sonst verschwände die Zeile unter dem Menü. */
  private startReadingTime(): void {
    const line = this.line();

    clearTimeout(this.lineTimer);
    this.isLineRead.set(false);
    this.spokenLine.set(line);

    if (line !== null) {
      const wordCount = line.text.split(/\s+/).length;

      this.lineTimer = setTimeout(
        () => this.isLineRead.set(true),
        Math.max(LINE_MS_MINIMUM, wordCount * LINE_MS_PER_WORD + LINE_MS_EXTRA),
      );
    }
  }

  private audioUrlOf(line: PlatformerLine | null): string | undefined {
    return questionAudioUrlOf(this.content, this.context(), line?.audio_path);
  }

  private praise(segments: readonly ClimbSegment[]): void {
    const names = segments.map(({ name }: ClimbSegment) => name).join(', ');

    clearTimeout(this.praiseTimer);
    this.praised.set(`Wieder bunt: ${names}`);
    this.praiseTimer = setTimeout((): void => this.praised.set(null), PRAISE_MS);
  }

  private finish():void {this.finishRequested.set(true);}
  protected completeLevel():void {
    const level = this.level();
    const save = this.climb();
    const found = heldFinds(level, save, this.run.foundBefore());
    const allThreads = hasAllThreads(level, save);
    const finds = {
      collected: collected(level, save, found, this.config().loot ?? {}),
      found,
      ...(allThreads === null ? {} : { allThreads }),
    };
    let outcome: EventOutcome = { kind: 'story', ...finds };

    if (level.gates.length > 0) {
      outcome = {
        kind: 'scored',
        correctFirstTry: save.mistakes === 0,
        retries: save.mistakes,
        answer: save.firstAnswers,
        gateRetries: level.gates.map((gate: Gate) => save.gateMistakes?.[gate.index] ?? 0),
        ...finds,
      };
    }

    this.finishStep(outcome);
  }

  private stockItem(id: string, amount: number): StockItem {
    const context = this.context();
    const rules = this.content.rulesFor(context.world_id, context.release_id);
    const label = rules?.labels?.['resources']?.[id];
    const cfg = this.config();
    const tile = ([ 'thread', 'button', 'treasure' ] as const).find(kind => cfg.loot?.[kind] === id);
    const image = (tile && cfg.look?.tiles?.[tile]?.prop) || label?.image;

    return {
      id,
      name: label?.name ?? id,
      amount,
      imageUrl: image === undefined ? null : this.content.assetUrl(context, image),
    };
  }
}
