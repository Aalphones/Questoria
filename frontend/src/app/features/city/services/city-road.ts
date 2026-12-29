import { Injectable, inject, signal } from '@angular/core';

import { CitySceneService } from '../../../services/city-scene.service';
import { cellKeys, hasRoad, roadProblem, roadSuggestion, type CityThing } from '../../../services/city-view.rules';
import { MAX_CELLS_PER_MOVE, type Cell } from '../../../services/city.rules';
import type { CellMark } from '../../base/city/city-canvas.types';
import { CityFeedback } from './city-feedback';
import { CityHand } from './city-hand';

/** Straßen ziehen, entfernen und als Vorschlag an ein Haus legen. */
@Injectable()
export class CityRoad {
  private readonly scene = inject(CitySceneService);
  private readonly feedback = inject(CityFeedback);
  private readonly hand = inject(CityHand);

  readonly stroke = signal<readonly CellMark[]>([]);
  readonly problem = signal<string | null>(null);

  /** Nimmt auf, was geht. Was nicht geht, wird rot und bleibt beim Ablegen außen vor. */
  extend(cells: readonly Cell[]): void {
    const selection = this.hand.selection();
    const loaded = this.scene.loaded();
    const ground = this.scene.ground();
    if (selection.kind !== 'road' || loaded === null || ground === null || this.feedback.isSaving()) return;
    const { tool } = selection;
    if (this.stroke().length === 0) {
      this.feedback.clear();
      this.problem.set(null);
    }
    const marks = [...this.stroke()];
    for (const cell of cells) {
      const isKnown = marks.some(({ x, y }: CellMark) => x === cell.x && y === cell.y);
      if (isKnown || hasRoad(ground, cell) === (tool === 'lay')) continue;
      if (marks.filter(({ isOk }: CellMark) => isOk).length >= MAX_CELLS_PER_MOVE) {
        this.problem.set('Länger geht ein Weg nicht auf einmal. Lass los und ziehe dann weiter.');
        break;
      }
      const problem = roadProblem(loaded.world, loaded.rules, loaded.snapshot.world, tool, cell);
      if (problem !== null) this.problem.set(problem);
      marks.push({ ...cell, isOk: problem === null });
    }
    this.stroke.set(marks);
  }

  async finish(): Promise<void> {
    const selection = this.hand.selection();
    const cells = this.stroke().filter(({ isOk }: CellMark) => isOk);
    const problem = this.problem();
    if (selection.kind !== 'road' || cells.length === 0) {
      this.drop();
      if (problem !== null) this.feedback.fail(problem);

      return;
    }
    const type = selection.tool === 'lay' ? 'lay_roads' : 'remove_roads';
    await this.feedback.run({ type, cells: cellKeys(cells) });
    this.drop();
  }

  drop(): void {
    this.stroke.set([]);
    this.problem.set(null);
  }

  /** Zeigt die Felder, die das Haus anschließen würden. Gebaut wird erst nach der Bestätigung. */
  propose(thing: CityThing): void {
    const loaded = this.scene.loaded();
    const ground = this.scene.ground();
    if (loaded === null || ground === null) return;
    const cells = roadSuggestion(loaded.world, loaded.rules, loaded.snapshot.world, ground, thing);
    this.feedback.clear();
    if (cells.length === 0) {
      this.feedback.fail('Rund um das Haus ist kein Feld für einen Weg frei. Versetze es.');

      return;
    }
    this.hand.put({ kind: 'proposal', fromId: thing.id, cells: cells.slice(0, MAX_CELLS_PER_MOVE) });
  }

  async buildProposal(): Promise<void> {
    const selection = this.hand.selection();
    if (selection.kind !== 'proposal' || this.feedback.isSaving()) return;
    const { cells, fromId } = selection;
    if ((await this.feedback.run({ type: 'lay_roads', cells: cellKeys(cells) })) !== null) {
      this.hand.put({ kind: 'building', id: fromId });
    }
  }
}
