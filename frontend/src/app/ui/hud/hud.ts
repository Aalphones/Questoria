import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import { PlayerProfile } from '../../models/auth.types';
import { WorldContext } from '../../models/content.types';
import { AuthService } from '../../services/auth.service';
import { ContentService } from '../../services/content.service';
import { GameStateService } from '../../services/game-state.service';
import { NarrationService, ReadingMode } from '../../services/narration.service';
import { ProfileService } from '../../services/profile.service';
import { InfoHint } from '../info-hint/info-hint';
import { SaveStatus } from './save-status/save-status';

/**
 * Kopfleiste auf jedem Spiel-Screen außer der Planetenkarte. Wird von jedem
 * Screen selbst eingebunden, nicht aus der Hülle heraus — jeder Screen kennt
 * seinen eigenen Rückweg (Design: `hub→login, level→hub, timeline→level,
 * map→timeline, dialog→map`). Modus-Umschalter und Ton-Knopf gehören der
 * Kopfleiste selbst — sie injiziert den `NarrationService` direkt. Ebenso der
 * Profil-Chip (Plan Phase 9): er zeigt das aktive Profil direkt aus
 * `ProfileService`/`GameStateService`, kein Screen reicht das durch.
 */
@Component({
  selector: 'qst-hud',
  imports: [RouterLink, SaveStatus, InfoHint],
  templateUrl: './hud.html',
  styleUrl: './hud.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscapeKeydown()',
  },
})
export class Hud {
  private readonly narration = inject(NarrationService);
  private readonly profileService = inject(ProfileService);
  private readonly gameState = inject(GameStateService);
  private readonly authService = inject(AuthService);
  private readonly content = inject(ContentService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly backLink = input<readonly string[] | null>(null);
  readonly worldTitle = input<string | null>(null);
  readonly levelLabel = input<string | null>(null);
  readonly levelLink = input<readonly string[] | null>(null);
  /** Nur für Ortsnamen in der Anzeige des Spielstands. */
  readonly world = input<WorldContext | null>(null);
  readonly progress = input<{ done: number; total: number } | null>(null);
  /** Gebiet, von dem aus die Basis geöffnet wird. Der Rückweg der Basis führt dorthin zurück. */
  readonly baseOrigin = input<string | null>(null);
  /** Die Basisansicht selbst blendet ihren eigenen Zugang aus. */
  readonly showsBaseLink = input(true);

  protected readonly levelExplanation = 'Die Lernstufe bestimmt, wie schwer die Aufgaben sind';
  protected readonly modeInfo =
    '„Bilder & Vorlesen“ liest dir Texte vor und zeigt kurze Fassungen. „Selbst lesen“ zeigt den ganzen Text, ohne dass etwas von allein gesprochen wird.';
  protected readonly soundInfo =
    'Der Ton spielt Aufnahmen und Computerstimme ab. Ist er aus, bleibt alles stumm, und du kannst trotzdem alles lesen und spielen.';
  protected readonly progressExplanation = 'Geschaffte Orte in dieser Welt';

  /** Nur Welten mit Basisvertrag haben einen Zugang, nie ein leerer Link in Altwelten. */
  protected readonly baseLink = computed<readonly string[] | null>(() => {
    const world = this.world();
    if (world === null || !this.showsBaseLink()) {
      return null;
    }
    const hasBase = this.content.rulesFor(world.world_id, world.release_id)?.base !== undefined;

    return hasBase ? ['/theme', world.world_id, 'base'] : null;
  });

  protected readonly baseQuery = computed<Record<string, string> | null>(() => {
    const origin = this.baseOrigin();

    return origin === null ? null : { from: origin };
  });

  protected readonly mode = this.narration.mode;
  protected readonly soundOn = this.narration.soundOn;

  protected readonly activeProfile = computed<PlayerProfile | null>(() => {
    const profileId = this.gameState.activeProfileId();

    if (profileId === null) {
      return null;
    }

    return this.profileService.profiles().find((profile) => profile.id === profileId) ?? null;
  });

  protected readonly avatarUrl = computed<string | null>(() => {
    const file = this.activeProfile()?.avatar ?? null;

    return file === null ? null : this.content.avatarUrl(file);
  });

  /** Wechselt der Avatar (anderes Profil, geändertes Bild), beginnt der Fehlerzustand neu. */
  protected readonly avatarFailed = linkedSignal<string | null, boolean>({
    source: () => this.avatarUrl(),
    computation: () => false,
  });

  protected readonly profileMenuOpen = signal(false);
  protected readonly moreOpen = signal(false);

  private readonly profileWrapper = viewChild<ElementRef<HTMLElement>>('profileWrapper');
  private readonly profileButton = viewChild<ElementRef<HTMLButtonElement>>('profileButton');
  private readonly moreWrapper = viewChild<ElementRef<HTMLElement>>('moreWrapper');
  private readonly moreButton = viewChild<ElementRef<HTMLButtonElement>>('moreButton');

  protected setMode(mode: ReadingMode): void {
    this.narration.setMode(mode);
  }

  protected toggleSound(): void {
    this.narration.toggleSound();
  }

  protected markAvatarFailed(): void {
    this.avatarFailed.set(true);
  }

  protected toggleProfileMenu(): void {
    this.profileMenuOpen.update((open) => !open);
  }

  protected closeProfileMenu(): void {
    this.profileMenuOpen.set(false);
  }

  protected toggleMore(): void {
    this.moreOpen.update((open: boolean) => !open);
  }

  protected onEscapeKeydown(): void {
    if (this.profileMenuOpen()) {
      this.closeProfileMenu();
      this.profileButton()?.nativeElement.focus();
    }

    if (this.moreOpen()) {
      this.moreOpen.set(false);
      this.moreButton()?.nativeElement.focus();
    }
  }

  protected logout(): void {
    this.closeProfileMenu();

    // Landet auf `/login` auch, wenn der Aufruf selbst scheitert (z. B. totes
    // Netz) — Abmelden darf niemanden im Spiel gefangen halten.
    this.authService
      .logout()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl('/login'),
        error: () => void this.router.navigateByUrl('/login'),
      });
  }

  protected onDocumentClick(event: Event): void {
    if (this.profileMenuOpen() && this.isOutside(event, this.profileWrapper())) {
      this.closeProfileMenu();
    }

    if (this.moreOpen() && this.isOutside(event, this.moreWrapper())) {
      this.moreOpen.set(false);
    }
  }

  private isOutside(event: Event, wrapper: ElementRef<HTMLElement> | undefined): boolean {
    return wrapper !== undefined && !wrapper.nativeElement.contains(event.target as Node);
  }
}
