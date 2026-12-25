import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { WorldContext } from '../../../models/content.types';
import { JournalEntry, SaveConflict } from '../../../models/save-journal.types';
import { DraftPreviewService } from '../../../services/draft-preview.service';
import { GameStateService } from '../../../services/game-state.service';
import { SaveJournal } from '../../../services/save-journal';
import { SaveSync } from '../../../services/save-sync.service';
import { InfoHint } from '../../info-hint/info-hint';
import { RoundButton } from '../../round-button/round-button';
import {
  BLOCK_TEXTS,
  FAILURE_TEXTS,
  MissionNames,
  MoveText,
  STATUS_LABELS,
  SaveStatusKind,
  describeMoves,
  describeState,
  formatTime,
} from './save-status.texts';

interface ConflictView {
  readonly id: string;
  readonly time: string;
  readonly moves: readonly MoveText[];
}

/**
 * Sagt, wo der Spielstand der aktiven Welt gerade liegt, und zeigt Züge, die nicht zum Serverstand
 * passen. Verworfen wird nur hier und nur nach Rückfrage.
 */
@Component({
  selector: 'qst-save-status',
  imports: [InfoHint, RoundButton],
  templateUrl: './save-status.html',
  styleUrl: './save-status.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaveStatus {
  private readonly journal = inject(SaveJournal);
  private readonly sync = inject(SaveSync);
  private readonly game = inject(GameStateService);
  private readonly preview = inject(DraftPreviewService);

  readonly world = input<WorldContext | null>(null);
  /** Zeile im Menü statt Marke in der Kopfleiste. Sie erscheint nur, wenn etwas nicht gesichert ist. */
  readonly isMenuRow = input(false);

  private readonly entry = computed<JournalEntry | null>(() => {
    const world = this.game.activeThemeId();
    return world === null || this.preview.active() ? null : (this.journal.current()[world] ?? null);
  });

  /** Warum gerade nichts gespeichert wird, `null` ohne Hindernis. */
  protected readonly problem = computed<string | null>(() => {
    const world = this.game.activeThemeId();
    if (world === null || this.preview.active()) return null;
    const failure = this.journal.failure();
    if (failure !== null) return FAILURE_TEXTS[failure];
    const block = this.journal.blockOf(world);
    return block === null ? null : BLOCK_TEXTS[block];
  });

  protected readonly kind = computed<SaveStatusKind | null>(() => {
    if (this.problem() !== null) return 'failed';
    const entry = this.entry();
    if (entry === null) return null;
    if (entry.conflicts.length > 0) return 'conflict';
    return this.hasOpenMoves() ? 'local' : 'saved';
  });

  protected readonly label = computed<string>(() => {
    const kind = this.kind();
    return kind === null ? '' : STATUS_LABELS[kind];
  });

  protected readonly hasOpenMoves = computed<boolean>(() => {
    const entry = this.entry();
    return entry !== null && (entry.actions.length > 0 || entry.packet !== null);
  });

  protected readonly isUnclear = computed<boolean>(() => {
    const entry = this.entry();
    return entry !== null && this.sync.transportOf(entry.world) === 'unclear';
  });

  private readonly missionNames = computed<MissionNames>(() => {
    const nodes = (this.world()?.maps ?? []).flatMap((map) => map.nodes);
    return new Map(nodes.map((node) => [node.episode_ref ?? node.id, node.name]));
  });

  protected readonly conflicts = computed<readonly ConflictView[]>(() =>
    (this.entry()?.conflicts ?? []).map((conflict: SaveConflict) => ({
      id: conflict.id,
      time: formatTime(conflict.atMs),
      moves: describeMoves(conflict.moves, this.missionNames(), this.world()?.economy),
    })),
  );

  protected readonly currentState = computed<readonly string[]>(() => {
    const entry = this.entry();
    return entry === null
      ? []
      : describeState(entry.local.state, this.missionNames(), this.world()?.economy);
  });

  protected readonly retryInfo =
    'Dein Stand liegt sicher auf diesem Gerät. „Erneut synchronisieren“ schickt ihn noch einmal an den Server, damit andere Geräte ihn sehen.';
  protected readonly discardInfo =
    'Diese Schritte passten nicht zum Stand auf dem Server und zählen deshalb nicht. Behalten lässt sie sichtbar liegen. Verwerfen löscht sie endgültig, nach einer zweiten Frage.';

  /** Dieser Konflikt wartet auf die zweite Bestätigung. */
  protected readonly discarding = signal<string | null>(null);

  protected open(dialog: HTMLDialogElement): void {
    this.discarding.set(null);
    dialog.showModal();
  }

  protected retry(): void {
    const entry = this.entry();
    if (entry !== null) this.sync.request(entry.world);
  }

  protected async discard(conflictId: string): Promise<void> {
    const entry = this.entry();
    if (entry !== null) await this.sync.discard(entry.world, conflictId);
    this.discarding.set(null);
  }
}
