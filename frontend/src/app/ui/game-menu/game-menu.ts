import { BoardNavigation } from '../../features/events/assembly/board-navigation';
import { entryStep } from '../../services/world-type.rules';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  afterNextRender, DestroyRef,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { WorldContext } from '../../models/content.types';
import { AuthService } from '../../services/auth.service';
import { DraftPreviewService } from '../../services/draft-preview.service';
import { ContentService } from '../../services/content.service';
import { DevelopmentService } from '../../services/development.service';
import { FullscreenService } from '../../services/fullscreen.service';
import { GameStateService } from '../../services/game-state.service';
import { MusicService } from '../../services/music.service';
import { NarrationService } from '../../services/narration.service';
import { hapticsAvailable, hapticsEnabled, setHapticsEnabled } from '../../services/haptics';
import { offersLevelChoice } from '../../services/progress.rules';
import { ProgressService } from '../../services/progress.service';
import type { ResetOutcome } from '../../services/save-sync.service';
import { SaveStatus } from '../save-status/save-status';
import { Icon } from '../icon/icon';
import { IconName } from '../icon/icon-paths';
import { MainButton } from '../main-button/main-button';
import { RoundButton } from '../round-button/round-button';
import { PauseWay } from './game-menu.types';

interface Way {
  readonly label: string;
  readonly icon: IconName;
  /** Ohne Ziel schließt der Weg nur das Menü. */
  readonly link: readonly string[] | null;
  readonly run?: () => void;
}

const RESET_PROBLEMS: Readonly<Record<Exclude<ResetOutcome, 'done'>, string>> = {
  offline: 'Der Server ist nicht erreichbar. Zurücksetzen geht nur online. Es wurde nichts geändert.',
  unclear: 'Der Server hat nicht geantwortet. Ob zurückgesetzt wurde, zeigt sich, sobald die Verbindung wieder steht.',
  failed: 'Das Zurücksetzen hat nicht geklappt. Dein Stand bleibt. Bitte versuche es noch einmal.',
};

/**
 * Der Knopf oben links und das Menü dahinter, auf jedem Spielbildschirm gleich. Den Fokus fängt
 * und gibt der modale Dialog des Browsers zurück, ebenso schließt er bei Escape.
 */
@Component({
  selector: 'qst-game-menu',
  imports: [Icon, MainButton, RoundButton, RouterLink, SaveStatus],
  templateUrl: './game-menu.html',
  styleUrl: './game-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameMenu {
  private readonly auth = inject(AuthService);
  private readonly content = inject(ContentService);
  private readonly preview = inject(DraftPreviewService);
  private readonly development = inject(DevelopmentService);
  private readonly gameState = inject(GameStateService);
  protected readonly fullscreen=inject(FullscreenService);
  private readonly music = inject(MusicService);
  private readonly narration = inject(NarrationService);
  private readonly progress = inject(ProgressService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly resetDialog = viewChild.required<ElementRef<HTMLDialogElement>>('resetDialog');
  constructor(){
    const destroy=inject(DestroyRef);
    afterNextRender(()=>{
      for(const dialog of [this.dialog().nativeElement,this.resetDialog().nativeElement]){
        const detach=new BoardNavigation(dialog,true,{blocked:()=>!dialog.open,cancel:()=>{if(!dialog.open)return false;dialog.close();return true;}}).attach();
        destroy.onDestroy(detach);
      }
    });
  }


  protected readonly tactileAvailable=hapticsAvailable;
  protected readonly tactile=signal(hapticsEnabled());
  protected toggleTactile():void { this.tactile.update(value=>!value);setHapticsEnabled(this.tactile()); }

  /** Ohne Welt, also auf der Galaxie, entfallen die Wege. */
  readonly world = input<WorldContext | null>(null);
  /** Während einer Mission heißt derselbe Knopf „Pause“. */
  readonly isPause = input(false);
  /** Ohne eigenen Knopf öffnet der Bildschirm das Menü über `isOpen`, etwa aus der Kopfleiste. */
  readonly hasTrigger = input(true);
  /** Ziel von „Zur Karte“ in der Pause. */
  readonly mapLink = input<readonly string[] | null>(null);
  readonly mapLabel = input('Zur Karte');
  /** Eigene Wege des Bildschirms, in der Pause zwischen „Weiterspielen“ und „Zur Karte“. */
  readonly extraWays = input<readonly PauseWay[]>([]);
  readonly localOptions = input(false);
  readonly resumeGame = input<(() => void) | null>(null);
  private closingProgrammatically=false;
  readonly openLocalOptions = output<void>();
  protected launchLocalOptions():void { this.close(); this.openLocalOptions.emit(); }
  /** Auch das laufende Event darf die Pause öffnen, etwa beim Wechsel des Tabs. */
  readonly isOpen = model(false);

  /** Die Auftragszentrale hängt an keiner Welt und steht nur Autoren und dem Betreiber offen. */
  protected readonly hasDevelopment = computed<boolean>(() => {
    const role = this.auth.currentUser()?.role;

    return this.world() === null && !this.isPause() && role !== undefined && role !== 'spieler';
  });
  protected readonly waitingCount = this.development.waitingCount;

  /** Die Zahl wartender Freigaben sieht nur, wer entscheidet. */
  private readonly loadWaiting = effect(() => {
    if (this.hasDevelopment() && this.auth.currentUser()?.is_admin) {
      untracked(() => void this.development.loadWaiting());
    }
  });

  private readonly showWhenOpen = afterRenderEffect(() => {
    const dialog = this.dialog().nativeElement;

    if (this.isOpen() && !dialog.open) {
      dialog.showModal();
    } else if (!this.isOpen() && dialog.open) {
      this.closingProgrammatically=true;dialog.close();
    }
  });

  protected readonly triggerIcon = computed<IconName>(() => {
    if (this.isPause()) {
      return 'settings';
    }

    return 'menu';
  });
  protected readonly triggerLabel = computed<string>(() => {
    if (this.isPause()) {
      return 'Spielmenü';
    }

    return 'Menü';
  });

  /** Ein Weg steht nur da, wenn es ihn in dieser Welt gibt. Die Pause kennt nur zurück ins Spiel, die Wege des Events und zur Karte. */
  protected readonly ways = computed<readonly Way[]>(() => {
    if (this.isPause()) {
      return [
        { label: 'Weiterspielen', icon: 'next', link: null, run: this.resumeGame()??undefined },
        ...this.extraWays().map((way: PauseWay): Way => ({ ...way, link: null })),
        { label: this.mapLabel(), icon: 'map', link: this.mapLink() },
        ...(!this.preview.active() ? [{ label: 'Trophäenzimmer', icon: 'collection' as const, link: ['/sammlung'] }] : []),
      ];
    }

    const world = this.world();
    if (world === null) {
      return this.preview.active() ? [] : [{ label:'Trophäenzimmer',icon:'collection',link:['/sammlung'] }];
    }

    const root = ['/theme', world.world_id];
    const ways: Way[] = [{ label: world.world_type === 'hero_rpg' ? 'Helden-Hub' : world.world_type === 'single_game' ? 'Zum Spiel' : 'Karte', icon: 'map', link: [...root, entryStep(world.world_type)] }];
    if (this.content.rulesFor(world.world_id, world.release_id)?.base !== undefined) {
      ways.push({ label: 'Stadt', icon: 'city', link: ['/stadt', world.world_id] });
    }
    if (!this.preview.active() || world.cards?.cards?.length || Object.keys(world.economy?.medal ?? {}).length || world.achievements?.length) {
      ways.push({ label: 'Trophäenzimmer', icon: 'collection', link: this.preview.active() ? [...root, 'collection'] : ['/sammlung'] });
    }
    ways.push(...this.extraWays().map((way: PauseWay): Way => ({ ...way, link: null })));
    ways.push({ label: 'Andere Welt', icon: 'leave', link: ['/'] });

    return ways;
  });

  protected readonly soundOn = this.narration.soundOn;
  protected readonly musicOn = this.music.musicOn;
  protected readonly isListening = computed<boolean>(() => this.narration.mode() === 'listen');
  protected readonly levelLabel = computed(() => {
    const world = this.world();
    if (!world || !offersLevelChoice(world)) return null;
    return world.difficulty_levels.find(({ id }) => id === this.gameState.activeDifficultyLevel())?.label ?? 'Wählen';
  });
  protected readonly isResetting = signal(false);
  protected readonly resetProblem = signal<string | null>(null);

  /** Das Menü bleibt darunter offen, sonst liefe die Mission hinter der Rückfrage weiter. */
  protected openReset(dialog: HTMLDialogElement): void {
    this.resetProblem.set(null);
    dialog.showModal();
  }

  protected async confirmReset(dialog: HTMLDialogElement): Promise<void> {
    const world = this.world();
    if (!world || this.isResetting()) return;
    this.isResetting.set(true);
    this.resetProblem.set(null);
    const outcome = await this.progress.resetTheme(world.world_id);
    this.isResetting.set(false);
    if (outcome === 'done') {
      dialog.close();
      this.close();
      await this.router.navigate(['/theme', world.world_id, entryStep(world.world_type)], { replaceUrl: true });
    } else {
      this.resetProblem.set(RESET_PROBLEMS[outcome]);
    }
  }

  protected follow(way: Way): void {
    this.close();
    way.run?.();
  }

  /** Auch nach einem Weg: Führt er auf den Bildschirm, der schon offen ist, bliebe das Menü sonst stehen. */
  protected close(resume=false): void {
    this.isOpen.set(false);
    const dialog=this.dialog().nativeElement;
    if(dialog.open){this.closingProgrammatically=true;dialog.close();}
    if(resume)this.resumeGame()?.();
  }
  protected closed():void {
    this.isOpen.set(false);
    if(this.closingProgrammatically){this.closingProgrammatically=false;return;}
    this.resumeGame()?.();
  }

  protected toggleSound(): void {
    this.narration.toggleSound();
  }

  protected toggleMusic(): void {
    this.music.toggle();
  }

  protected toggleListening(): void {
    if (this.isListening()) {
      this.narration.setMode('read');
    } else {
      this.narration.setMode('listen');
    }
  }
}
