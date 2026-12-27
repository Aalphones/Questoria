import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { TrophyIcon } from '../../../ui/trophy-icon/trophy-icon';
import { MAX_STARS } from '../../../services/star.rules';
import type { PathNodeView } from '../map.rules';

/** Blätter des Lorbeerbogens: Winkel in Grad unter dem Medaillon, links und rechts gespiegelt. */
const LEAF_ANGLES: readonly number[] = [32, 47, 62, 77, 103, 118, 133, 148];
const LAUREL_RADIUS = 56;

interface Leaf {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
}

const LEAVES: readonly Leaf[] = LEAF_ANGLES.map((angle: number): Leaf => {
  const radians = (angle * Math.PI) / 180;

  return {
    x: 50 + LAUREL_RADIUS * Math.cos(radians),
    y: 50 + LAUREL_RADIUS * Math.sin(radians),
    // Die Blattspitzen zeigen von der Mitte unten weg nach oben.
    rotation: angle < 90 ? angle - 55 : angle + 55,
  };
});

/** Ein Knoten des Kapitelpfads: Medaillon, Schild, Truhe oder Raute, immer ein Knopf. */
@Component({
  selector: 'qst-path-node',
  imports: [TrophyIcon],
  templateUrl: './path-node.html',
  styleUrl: './path-node.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathNode {
  readonly node = input.required<PathNodeView>();
  readonly isSelected = input(false);

  readonly pressed = output<void>();

  protected readonly leaves = LEAVES;
  /** Medaillon, Boss-Schild und Truhe tragen ein Bild; die gezeichnete Truhe steht nur ohne eines. */
  protected readonly picture = computed<string | null>(() => {
    const { kind, pictureUrl, iconPictureUrl } = this.node();

    return kind === 'level' || kind === 'boss' || kind === 'reward' ? (iconPictureUrl ?? pictureUrl) : null;
  });
  protected readonly places = computed<readonly boolean[]>(() => {
    const trophies = this.node().trophies;

    return trophies === null
      ? []
      : Array.from({ length: MAX_STARS }, (_unused: unknown, index: number) => index < trophies);
  });
}
