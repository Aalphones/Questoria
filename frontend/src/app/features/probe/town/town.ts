import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { LOOKS } from '../probe-house-art';
import { paletteVariable } from '../probe-palette';
import { TownHouse } from '../probe-state';

/** Höhen der Häuser in Einheiten des Bilds, der Reihe nach. */
const HEIGHTS: readonly number[] = [46, 38, 54, 42, 58, 70, 40, 34, 48, 40, 52];
const HOUSE_SPACING = 20;
const HOUSE_WIDTH = 19;
const GROUND = 120;
const ROOF_HEIGHT = 10;
/** So viel höher wird das Dach des Ateliers je geflicktem Stück. */
const ATELIER_ROOF_STEP = 6;

interface TownWindow {
  readonly x: number;
  readonly y: number;
}

interface TownShape {
  readonly name: string;
  readonly isColored: boolean;
  readonly wall: string;
  readonly roof: string;
  readonly left: number;
  readonly top: number;
  readonly height: number;
  readonly roofPoints: string;
  readonly windows: readonly TownWindow[];
  /** Dachfenster des Ateliers, eines je geflicktem Stück. */
  readonly skylights: readonly TownWindow[];
}

/** Die Altstadt von weitem: durch das Fenster des Ateliers und am Schluss. */
@Component({
  selector: 'qst-probe-town',
  imports: [],
  templateUrl: './town.html',
  styleUrl: './town.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.probe-town--finale]': 'isFinale()' },
})
export class Town {
  readonly houses = input.required<readonly TownHouse[]>();
  /** Geflickte Stücke, so groß und hell ist das Atelierhaus. */
  readonly repaired = input<number>(0);
  /** Am Schluss: Farbwelle, Fenster reihum, dann der graue Turm. */
  readonly isFinale = input<boolean>(false);

  protected readonly shapes = computed<readonly TownShape[]>(() =>
    this.houses().map((house: TownHouse, index: number) => this.shape(house, index)),
  );

  private shape(house: TownHouse, index: number): TownShape {
    const look = LOOKS[house.look];
    const height = HEIGHTS[index % HEIGHTS.length] ?? 40;
    const left = 2 + index * HOUSE_SPACING;
    const top = GROUND - height;
    const grown = house.look === 'atelier' ? this.repaired() : 0;
    const peak = top - ROOF_HEIGHT - grown * ATELIER_ROOF_STEP;
    const middle = left + HOUSE_WIDTH / 2;

    return {
      name: house.name,
      isColored: house.isColored,
      wall: paletteVariable(look.wall),
      roof: paletteVariable(look.roof),
      left,
      top,
      height,
      roofPoints: `${left - 1},${top} ${middle},${peak} ${left + HOUSE_WIDTH + 1},${top}`,
      windows: [6, 19].flatMap((offset: number) =>
        [3.5, 11].map((column: number) => ({ x: left + column, y: top + offset })),
      ),
      skylights: Array.from({ length: grown }, (_, step: number) => ({
        x: middle - 2.25,
        y: top - 7 - step * ATELIER_ROOF_STEP,
      })),
    };
  }
}
