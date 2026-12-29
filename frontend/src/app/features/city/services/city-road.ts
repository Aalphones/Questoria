import { Injectable, inject, signal } from '@angular/core';

import { CitySceneService } from '../../../services/city-scene.service';
import { cellKeys, hasRoad, roadProblem, roadSuggestion, type CityThing, type RoadTool } from '../../../services/city-view.rules';
import { MAX_CELLS_PER_MOVE, type Cell } from '../../../services/city.rules';
import type { CellMark } from '../canvas/city-canvas.types';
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
    const ground = this.scene.ground();
    if (selection.kind !== 'road' || ground === null || this.feedback.isSaving()) return;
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
      const problem = this.problemAt(tool, cell);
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
    await this.apply(selection.tool, cells);
    this.drop();
  }

  drop(): void {
    this.stroke.set([]);
    this.problem.set(null);
  }

  /** Zeigt die Felder, die das Haus anschließen würden. Gebaut wird erst nach der Bestätigung. */
  propose(thing: CityThing): void {
    const ground = this.scene.ground();
    if (ground === null) return;
    const cells = roadSuggestion(ground, thing, (cell) => this.problemAt('lay', cell) === null);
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
    if (await this.apply('lay', cells)) {
      this.hand.put({ kind: 'building', id: fromId });
    }
  }

  private problemAt(tool: RoadTool, cell: Cell): string | null {
    const district = this.scene.districtAt(cell);
    if (district?.isUnavailable) return 'Die Regeln dieser Welt fehlen gerade.';
    const loaded = this.scene.worldOf(district?.worldId ?? '');
    if (loaded === null) return 'Hier liegt kein Bauland.';
    return roadProblem(loaded.world, loaded.rules, loaded.snapshot.world, tool, this.scene.local(loaded, cell));
  }

  private async apply(tool: RoadTool, cells: readonly Cell[]): Promise<boolean> {
    const byWorld = new Map<string, Cell[]>();
    for (const cell of cells) {
      const district = this.scene.districtAt(cell);
      const loaded = this.scene.worldOf(district?.worldId ?? '');
      if (loaded === null) continue;
      const id = loaded.world.world_id;
      const local = this.scene.local(loaded, cell);
      byWorld.set(id, [...byWorld.get(id) ?? [], local]);
    }
    const type = tool === 'lay' ? 'lay_roads' : 'remove_roads';
    for (const [id, positions] of byWorld) {
      if ((await this.feedback.runFor(id, { type, cells: cellKeys(positions) })) === null) return false;
    }
    return byWorld.size > 0;
  }
}
